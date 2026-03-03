import * as THREE from 'three';
import { SimplexNoise } from '../lib/SimplexNoise.js';

/**
 * RiverSystem — generates animated river water planes for terrain chunks.
 * River paths are defined by a global noise function so they connect across chunks.
 */
const riverNoise = new SimplexNoise(77);
const riverNoise2 = new SimplexNoise(133);

export class RiverSystem {
    /**
     * Check if a world coordinate is on a river.
     */
    static isRiver(wx, wz) {
        // Primary river — wide, meandering
        const r1 = riverNoise.noise2D(wx * 0.004, wz * 0.004);
        // Secondary tributary
        const r2 = riverNoise2.noise2D(wx * 0.007 + 50, wz * 0.007 + 50);

        const primaryWidth = 0.06;
        const secondaryWidth = 0.04;

        return Math.abs(r1) < primaryWidth || Math.abs(r2) < secondaryWidth;
    }

    /**
     * Get river depth factor (0 = edge, 1 = center) for terrain carving.
     */
    static getRiverDepth(wx, wz) {
        const r1 = Math.abs(riverNoise.noise2D(wx * 0.004, wz * 0.004));
        const r2 = Math.abs(riverNoise2.noise2D(wx * 0.007 + 50, wz * 0.007 + 50));

        const pw = 0.06;
        const sw = 0.04;

        let depth = 0;
        if (r1 < pw) depth = Math.max(depth, 1 - r1 / pw);
        if (r2 < sw) depth = Math.max(depth, 1 - r2 / sw);
        return depth;
    }

    /**
     * Create river water mesh for a chunk.
     */
    static createWaterMesh(chunkWorldX, chunkWorldZ, chunkSize, getBaseHeight) {
        const segments = 64;
        const geo = new THREE.PlaneGeometry(chunkSize, chunkSize, segments, segments);
        geo.rotateX(-Math.PI / 2);

        const positions = geo.attributes.position;
        const uvs = geo.attributes.uv;
        const colors = [];
        let hasWater = false;

        for (let i = 0; i < positions.count; i++) {
            const lx = positions.getX(i);
            const lz = positions.getZ(i);
            const wx = chunkWorldX + lx;
            const wz = chunkWorldZ + lz;

            const isOnRiver = RiverSystem.isRiver(wx, wz);

            if (isOnRiver) {
                hasWater = true;
                const baseH = getBaseHeight(wx, wz);
                // Water sits slightly below terrain
                positions.setY(i, baseH - 1.5);

                // Deeper blue in center
                const depth = RiverSystem.getRiverDepth(wx, wz);
                const r = 0.15 - depth * 0.05;
                const g = 0.45 - depth * 0.1;
                const b = 0.7 + depth * 0.15;
                colors.push(r, g, b, 0.75);
            } else {
                // Push non-river vertices way below to hide them
                positions.setY(i, -100);
                colors.push(0, 0, 0, 0);
            }
        }

        if (!hasWater) return null;

        geo.setAttribute(
            'color',
            new THREE.Float32BufferAttribute(colors, 4)
        );
        geo.computeVertexNormals();

        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.7,
            roughness: 0.15,
            metalness: 0.3,
            side: THREE.DoubleSide,
            depthWrite: false,
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        return mesh;
    }

    /**
     * Animate water UV offset for flow effect.
     */
    static animateWater(waterMesh, time) {
        if (!waterMesh) return;
        const uvs = waterMesh.geometry.attributes.uv;
        // We animate via material offset instead for simplicity
        if (waterMesh.material.map) {
            waterMesh.material.map.offset.y = time * 0.02;
        }
    }
}
