import * as THREE from 'three';
import { SimplexNoise } from '../lib/SimplexNoise.js';
import { TreeSystem } from './TreeSystem.js';
import { PondSystem } from './PondSystem.js';

/**
 * Global terrain noise — shared so all chunks produce continuous terrain.
 */
const terrainNoise = new SimplexNoise(12345);
const mountainNoise = new SimplexNoise(54321);
const detailNoise = new SimplexNoise(99999);
const colorNoise = new SimplexNoise(77777);

/**
 * Get terrain height at any world coordinate.
 */
export function getTerrainHeight(wx, wz) {
    // Base rolling terrain — gentle Amazon-like hills
    let h = terrainNoise.fbm(wx * 0.0025, wz * 0.0025, 4, 2.0, 0.5) * 25;

    // Mountain ridges — scattered, dramatic
    const mt = mountainNoise.fbm(wx * 0.001, wz * 0.001, 4, 2.2, 0.55);
    const mountainMask = Math.max(0, mt - 0.1) * 2.5;
    h += mountainMask * mountainMask * 50;

    // Gentle rolling detail
    h += detailNoise.noise2D(wx * 0.015, wz * 0.015) * 3;

    // Micro-terrain
    h += detailNoise.noise2D(wx * 0.06, wz * 0.06) * 0.8;

    // Ensure minimum ground level
    h = Math.max(h, 0.2);

    return h;
}

/**
 * TerrainChunk — single tile of the infinite Amazon world.
 */
export class TerrainChunk {
    constructor(chunkX, chunkZ, size = 200, segments = 100) {
        this.chunkX = chunkX;
        this.chunkZ = chunkZ;
        this.size = size;
        this.segments = segments;

        this.worldX = chunkX * size;
        this.worldZ = chunkZ * size;

        this.group = new THREE.Group();
        this.group.position.set(this.worldX, 0, this.worldZ);

        this.terrainMesh = null;

        this._build();
    }

    _build() {
        this._buildTerrain();
        this._buildTrees();
        this._buildPonds();
    }

    _buildTerrain() {
        const geo = new THREE.PlaneGeometry(
            this.size, this.size,
            this.segments, this.segments
        );
        geo.rotateX(-Math.PI / 2);

        const positions = geo.attributes.position;
        const colors = new Float32Array(positions.count * 3);

        // Lush Amazon palette
        const deepForest = new THREE.Color(0x1a4d1a);
        const richGreen = new THREE.Color(0x2d6a2d);
        const lushGreen = new THREE.Color(0x3d8b3d);
        const lightGreen = new THREE.Color(0x5a9e4a);
        const dryGrass = new THREE.Color(0x6b8e4e);
        const dirtColor = new THREE.Color(0x7a6b4f);
        const rockColor = new THREE.Color(0x7a7a7a);
        const snowColor = new THREE.Color(0xe8e8e8);
        const tmpColor = new THREE.Color();

        for (let i = 0; i < positions.count; i++) {
            const lx = positions.getX(i);
            const lz = positions.getZ(i);
            const wx = this.worldX + lx;
            const wz = this.worldZ + lz;

            const h = getTerrainHeight(wx, wz);
            positions.setY(i, h);

            // Noise-based color variation for organic look
            const cn = colorNoise.noise2D(wx * 0.03, wz * 0.03) * 0.12;
            const cn2 = colorNoise.noise2D(wx * 0.08, wz * 0.08) * 0.06;

            // Color by height — very lush at lower altitudes
            if (h < 3) {
                tmpColor.lerpColors(deepForest, richGreen, h / 3);
            } else if (h < 10) {
                const t = (h - 3) / 7;
                tmpColor.lerpColors(richGreen, lushGreen, t);
            } else if (h < 22) {
                const t = (h - 10) / 12;
                tmpColor.lerpColors(lushGreen, lightGreen, t);
            } else if (h < 35) {
                const t = (h - 22) / 13;
                tmpColor.lerpColors(lightGreen, dryGrass, t);
            } else if (h < 45) {
                const t = (h - 35) / 10;
                tmpColor.lerpColors(dryGrass, dirtColor, t);
            } else if (h < 55) {
                const t = (h - 45) / 10;
                tmpColor.lerpColors(dirtColor, rockColor, t);
            } else if (h < 70) {
                const t = (h - 55) / 15;
                tmpColor.lerpColors(rockColor, snowColor, t);
            } else {
                tmpColor.copy(snowColor);
            }

            // Apply noise-based color variation
            tmpColor.r = Math.max(0, Math.min(1, tmpColor.r + cn + cn2));
            tmpColor.g = Math.max(0, Math.min(1, tmpColor.g + cn + cn2));
            tmpColor.b = Math.max(0, Math.min(1, tmpColor.b + cn * 0.5));

            colors[i * 3] = tmpColor.r;
            colors[i * 3 + 1] = tmpColor.g;
            colors[i * 3 + 2] = tmpColor.b;
        }

        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.0,
            flatShading: false,
        });

        this.terrainMesh = new THREE.Mesh(geo, mat);
        this.terrainMesh.castShadow = true;
        this.terrainMesh.receiveShadow = true;
        this.group.add(this.terrainMesh);
    }

    _buildTrees() {
        TreeSystem.populate(
            this.group,
            this.worldX, this.worldZ,
            this.size,
            getTerrainHeight
        );
    }

    _buildPonds() {
        PondSystem.populate(
            this.group,
            this.worldX, this.worldZ,
            this.size,
            getTerrainHeight
        );
    }

    reposition(newChunkX, newChunkZ) {
        while (this.group.children.length > 0) {
            const child = this.group.children[0];
            this.group.remove(child);
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                else child.material.dispose();
            }
        }

        this.chunkX = newChunkX;
        this.chunkZ = newChunkZ;
        this.worldX = newChunkX * this.size;
        this.worldZ = newChunkZ * this.size;
        this.group.position.set(this.worldX, 0, this.worldZ);

        this._build();
    }

    dispose() {
        this.group.traverse((child) => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                else child.material.dispose();
            }
        });
    }
}
