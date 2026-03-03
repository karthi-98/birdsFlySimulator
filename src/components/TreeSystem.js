import * as THREE from 'three';
import { SimplexNoise } from '../lib/SimplexNoise.js';

/**
 * TreeSystem — Dense Amazon-style rainforest canopy.
 * Uses InstancedMesh for performance with hundreds of trees per chunk.
 * Multiple canopy layers: emergent giants, main canopy, understory.
 */

const treeNoise = new SimplexNoise(42);
const clusterNoise = new SimplexNoise(88);

// ── Shared Geometries (created once) ──────────────────────
let geoCache = null;

function getGeometries() {
    if (geoCache) return geoCache;

    geoCache = {
        // Emergent layer — tall tropical giants
        tallTrunk: new THREE.CylinderGeometry(0.3, 0.55, 8, 4),
        tallCanopy1: new THREE.SphereGeometry(5.5, 5, 4),

        // Main canopy — dense mid-level trees
        midTrunk: new THREE.CylinderGeometry(0.2, 0.35, 5, 4),
        midCanopy: new THREE.SphereGeometry(4.5, 5, 4),

        // Palm trees
        palmTrunk: new THREE.CylinderGeometry(0.15, 0.25, 7, 4),
        palmCanopy: new THREE.DodecahedronGeometry(3, 0),
    };

    // Pre-translate geometries so pivots are at the base
    geoCache.tallTrunk.translate(0, 4, 0);
    geoCache.tallCanopy1.translate(0, 11, 0);
    geoCache.midTrunk.translate(0, 2.5, 0);
    geoCache.midCanopy.translate(0, 7, 0);
    geoCache.palmTrunk.translate(0, 3.5, 0);
    geoCache.palmCanopy.translate(0, 8.5, 0);

    return geoCache;
}

// ── Color Palettes ────────────────────────────────────────
const CANOPY_COLORS = [
    0x1a5c1a, 0x1e6b1e, 0x236d23, 0x2d7d2d,
    0x1b6e1b, 0x257025, 0x1f5f1f, 0x2a7a2a,
    0x195819, 0x207020, 0x186418, 0x167216,
    0x1d651d, 0x307530, 0x266e26, 0x1c5e1c,
];

const DARK_CANOPY_COLORS = [
    0x124012, 0x0f3a0f, 0x143814, 0x164516,
    0x0e350e, 0x113e11, 0x0d320d, 0x154215,
];

const TRUNK_COLORS = [
    0x5d4037, 0x4e342e, 0x6d4c41, 0x795548,
    0x3e2723, 0x4a3728, 0x5a4535, 0x6b5040,
];

export class TreeSystem {
    /**
     * Populate a chunk with dense Amazon-style forest.
     * @param {THREE.Group} parentGroup
     * @param {number} chunkWorldX
     * @param {number} chunkWorldZ
     * @param {number} chunkSize
     * @param {Function} getHeight
     */
    static populate(parentGroup, chunkWorldX, chunkWorldZ, chunkSize, getHeight) {
        const geo = getGeometries();
        const dummy = new THREE.Object3D();
        const color = new THREE.Color();
        const halfSize = chunkSize / 2;

        // Collect tree positions for all layers
        const emergent = [];
        const canopy = [];
        const palms = [];

        // Sampling grid — balance density vs performance
        const sampleStep = 7;

        for (let lx = -halfSize + 2; lx < halfSize - 2; lx += sampleStep) {
            for (let lz = -halfSize + 2; lz < halfSize - 2; lz += sampleStep) {
                // Add jitter for natural distribution
                const jx = lx + (Math.random() - 0.5) * sampleStep * 0.9;
                const jz = lz + (Math.random() - 0.5) * sampleStep * 0.9;
                const wx = chunkWorldX + jx;
                const wz = chunkWorldZ + jz;

                const h = getHeight(wx, wz);

                // No trees underwater or on very high peaks
                if (h < 1) continue;
                if (h > 50) continue;

                // Steepness check
                const hx = getHeight(wx + 2, wz);
                const hz = getHeight(wx, wz + 2);
                const slope = Math.abs(hx - h) + Math.abs(hz - h);
                if (slope > 8) continue;

                // Density modulation via noise — create clearings and dense clusters
                const density = clusterNoise.fbm(wx * 0.008, wz * 0.008, 3, 2.0, 0.5);

                // Dense forest below mid-altitude
                if (h < 35) {
                    if (density > -0.3) {
                        canopy.push({ x: jx, z: jz, h, wx, wz });
                    }

                    // Emergent giants — scattered above the canopy
                    if (density > 0.2 && Math.random() < 0.1) {
                        emergent.push({ x: jx, z: jz, h, wx, wz });
                    }

                    // Palm trees — near lower areas
                    if (h < 15 && density > -0.1 && Math.random() < 0.15) {
                        palms.push({ x: jx, z: jz, h, wx, wz });
                    }
                } else if (h < 50) {
                    if (density > 0.1 && Math.random() < 0.3) {
                        canopy.push({ x: jx, z: jz, h, wx, wz });
                    }
                }
            }
        }

        // ── Render Emergent Layer ────────────────────────────
        if (emergent.length > 0) {
            TreeSystem._createLayer(parentGroup, emergent, {
                canopyGeo: geo.tallCanopy1,
                trunkGeo: geo.tallTrunk,
                scaleMin: 0.9, scaleMax: 1.6,
                canopyColors: CANOPY_COLORS,
                trunkColors: TRUNK_COLORS,
                dummy, color,
            });
        }

        // ── Render Main Canopy ──────────────────────────────
        if (canopy.length > 0) {
            TreeSystem._createLayer(parentGroup, canopy, {
                canopyGeo: geo.midCanopy,
                trunkGeo: geo.midTrunk,
                scaleMin: 0.6, scaleMax: 1.3,
                canopyColors: CANOPY_COLORS,
                trunkColors: TRUNK_COLORS,
                dummy, color,
            });
        }

        if (palms.length > 0) {
            TreeSystem._createLayer(parentGroup, palms, {
                canopyGeo: geo.palmCanopy,
                trunkGeo: geo.palmTrunk,
                scaleMin: 0.7, scaleMax: 1.2,
                canopyColors: CANOPY_COLORS,
                trunkColors: TRUNK_COLORS,
                dummy, color,
            });
        }
    }

    /**
     * Create an instanced layer of trees.
     */
    static _createLayer(parentGroup, positions, opts) {
        const { canopyGeo, trunkGeo, scaleMin, scaleMax, canopyColors, trunkColors, dummy, color } = opts;
        const count = positions.length;

        // Canopy mesh — NO shadows for performance
        const canopyMat = new THREE.MeshStandardMaterial({
            roughness: 0.85,
            metalness: 0.0,
            flatShading: true,
        });
        const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, count);
        canopyMesh.castShadow = false;
        canopyMesh.receiveShadow = false;

        // Trunk mesh — NO shadows for performance
        const trunkMat = new THREE.MeshStandardMaterial({
            roughness: 0.95,
            metalness: 0.0,
        });
        const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
        trunkMesh.castShadow = false;

        for (let i = 0; i < count; i++) {
            const p = positions[i];
            const scale = scaleMin + Math.random() * (scaleMax - scaleMin);

            dummy.position.set(p.x, p.h, p.z);
            dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
            dummy.scale.set(scale, scale + Math.random() * 0.4, scale);
            dummy.updateMatrix();

            canopyMesh.setMatrixAt(i, dummy.matrix);
            trunkMesh.setMatrixAt(i, dummy.matrix);

            // Canopy color
            color.setHex(canopyColors[Math.floor(Math.random() * canopyColors.length)]);
            canopyMesh.setColorAt(i, color);

            // Trunk color
            color.setHex(trunkColors[Math.floor(Math.random() * trunkColors.length)]);
            trunkMesh.setColorAt(i, color);
        }

        canopyMesh.instanceMatrix.needsUpdate = true;
        if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
        trunkMesh.instanceMatrix.needsUpdate = true;
        if (trunkMesh.instanceColor) trunkMesh.instanceColor.needsUpdate = true;

        parentGroup.add(canopyMesh);
        parentGroup.add(trunkMesh);
    }
}
