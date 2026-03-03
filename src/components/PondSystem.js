import * as THREE from 'three';
import { SimplexNoise } from '../lib/SimplexNoise.js';

/**
 * PondSystem — Places natural-looking ponds/lagoons in flat terrain clearings.
 * Uses noise-based placement and custom geometry for organic pond shapes.
 */

const pondNoise = new SimplexNoise(55555);
const pondShapeNoise = new SimplexNoise(33333);

// ── Water colors — vibrant teal/blue for visibility ────────
const POND_CENTER_COLORS = [
    new THREE.Color(0x0d5e6e), // deep dark teal
    new THREE.Color(0x0a4f60), // deep blue-teal
    new THREE.Color(0x105868), // dark water
    new THREE.Color(0x0e5262), // dark pond
];

const POND_EDGE_COLORS = [
    new THREE.Color(0x2aa5a0), // bright teal edge
    new THREE.Color(0x30b0a8), // turquoise edge
    new THREE.Color(0x28a098), // green-teal edge
];

export class PondSystem {
    /**
     * Populate a chunk with ponds in flat, open areas.
     */
    static populate(parentGroup, chunkWorldX, chunkWorldZ, chunkSize, getHeight) {
        const halfSize = chunkSize / 2;
        const ponds = [];
        const scanStep = 22;

        for (let lx = -halfSize + 14; lx < halfSize - 14; lx += scanStep) {
            for (let lz = -halfSize + 14; lz < halfSize - 14; lz += scanStep) {
                const wx = chunkWorldX + lx;
                const wz = chunkWorldZ + lz;

                // Noise-based pond placement
                const pn = pondNoise.noise2D(wx * 0.005, wz * 0.005);
                if (pn < 0.18) continue;

                const h = getHeight(wx, wz);

                // Only in low-to-mid terrain
                if (h < 1.5 || h > 28) continue;

                // Flatness check — ponds only in relatively flat areas
                const dx = 4;
                const hN = getHeight(wx, wz - dx);
                const hS = getHeight(wx, wz + dx);
                const hE = getHeight(wx + dx, wz);
                const hW = getHeight(wx - dx, wz);
                const maxSlope = Math.max(
                    Math.abs(hN - h), Math.abs(hS - h),
                    Math.abs(hE - h), Math.abs(hW - h)
                );
                if (maxSlope > 4) continue;

                // Pond radius — varies by noise
                const sn = pondShapeNoise.noise2D(wx * 0.01, wz * 0.01);
                const radius = 7 + sn * 3 + pn * 5; // 7–15 range

                ponds.push({ lx, lz, wx, wz, h, radius });
            }
        }

        if (ponds.length === 0) return;

        for (const pond of ponds) {
            PondSystem._createPond(parentGroup, pond, getHeight);
        }
    }

    /**
     * Create a single pond with organic shape and clear water.
     */
    static _createPond(parentGroup, pond, getHeight) {
        const { lx, lz, h, radius } = pond;
        const segments = 36;
        const vertices = [];
        const indices = [];
        const colors = [];

        // Water level — sits ON TOP of terrain so it's visible from above
        const waterY = h + 0.15;

        // Center vertex
        vertices.push(0, waterY, 0);

        // Center = darker deep water color
        const centerColor = POND_CENTER_COLORS[
            Math.floor(Math.abs(pond.wx * 0.07 + pond.wz * 0.13)) % POND_CENTER_COLORS.length
        ];
        colors.push(centerColor.r, centerColor.g, centerColor.b);

        // Edge color
        const edgeColor = POND_EDGE_COLORS[
            Math.floor(Math.abs(pond.wx * 0.11 + pond.wz * 0.07)) % POND_EDGE_COLORS.length
        ];

        for (let i = 0; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2;

            // Organic edge distortion
            const en = pondShapeNoise.noise2D(
                Math.cos(angle) * 1.8 + pond.wx * 0.04,
                Math.sin(angle) * 1.8 + pond.wz * 0.04
            );
            const r = radius * (0.65 + en * 0.35);

            const vx = Math.cos(angle) * r;
            const vz = Math.sin(angle) * r;

            // Edge Y — blend between water level and terrain
            const edgeWorldX = pond.wx + vx;
            const edgeWorldZ = pond.wz + vz;
            const edgeTerrainH = getHeight(edgeWorldX, edgeWorldZ);
            const edgeY = Math.max(waterY - 0.1, edgeTerrainH + 0.08);

            vertices.push(vx, edgeY, vz);

            // Gradient from edge color to slightly blended
            const t = 0.7 + en * 0.3;
            const vc = edgeColor.clone().lerp(centerColor, 1 - t);
            colors.push(vc.r, vc.g, vc.b);

            if (i > 0) {
                indices.push(0, i, i + 1);
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();

        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.88,
            roughness: 0.08,
            metalness: 0.45,
            side: THREE.DoubleSide,
            depthWrite: false,
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(lx, 0, lz);
        mesh.receiveShadow = true;
        parentGroup.add(mesh);

        // Darker center disc for depth illusion
        PondSystem._addDepthCenter(parentGroup, pond, waterY);
    }

    /**
     * Inner darker disc — creates visual depth illusion.
     */
    static _addDepthCenter(parentGroup, pond, waterY) {
        const innerRadius = pond.radius * 0.4;
        const innerGeo = new THREE.CircleGeometry(innerRadius, 18);
        innerGeo.rotateX(-Math.PI / 2);

        const innerMat = new THREE.MeshStandardMaterial({
            color: 0x093a45,
            transparent: true,
            opacity: 0.5,
            roughness: 0.05,
            metalness: 0.55,
            depthWrite: false,
        });

        const innerMesh = new THREE.Mesh(innerGeo, innerMat);
        innerMesh.position.set(pond.lx, waterY + 0.05, pond.lz);
        parentGroup.add(innerMesh);
    }
}
