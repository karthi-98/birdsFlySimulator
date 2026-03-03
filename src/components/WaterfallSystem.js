import * as THREE from 'three';
import { RiverSystem } from './RiverSystem.js';

/**
 * WaterfallSystem — particle-based waterfalls where rivers meet steep terrain drops.
 * Detects cliff edges per chunk and spawns sprite cascades + mist.
 */
export class WaterfallSystem {
    /**
     * Scan a chunk for waterfall locations and create particle effects.
     */
    static createWaterfalls(parentGroup, chunkWorldX, chunkWorldZ, chunkSize, getHeight) {
        const waterfalls = [];
        const step = 8;
        const halfSize = chunkSize / 2;

        // Scan grid for steep drops along river paths
        for (let lx = -halfSize; lx < halfSize; lx += step) {
            for (let lz = -halfSize; lz < halfSize; lz += step) {
                const wx = chunkWorldX + lx;
                const wz = chunkWorldZ + lz;

                if (!RiverSystem.isRiver(wx, wz)) continue;

                const h = getHeight(wx, wz);

                // Check steepness in cardinal directions
                const neighbors = [
                    getHeight(wx + step, wz),
                    getHeight(wx - step, wz),
                    getHeight(wx, wz + step),
                    getHeight(wx, wz - step),
                ];

                for (const nh of neighbors) {
                    const drop = h - nh;
                    if (drop > 8) {
                        // Found a cliff edge along a river — create waterfall
                        waterfalls.push({
                            x: lx,
                            y: h,
                            z: lz,
                            dropHeight: drop,
                        });
                        break;
                    }
                }
            }
        }

        // Create waterfall effects (limit per chunk for performance)
        const maxFalls = Math.min(waterfalls.length, 3);
        const created = [];

        for (let i = 0; i < maxFalls; i++) {
            const wf = waterfalls[i];
            const effect = WaterfallSystem._createFallEffect(wf, parentGroup);
            created.push(effect);
        }

        return created;
    }

    static _createFallEffect(wf, parentGroup) {
        const group = new THREE.Group();
        group.position.set(wf.x, 0, wf.z);

        // Cascade sprites — vertical column of misty white
        const spriteCount = Math.floor(wf.dropHeight / 2);
        const spriteMat = new THREE.SpriteMaterial({
            color: 0xddeeff,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });

        for (let j = 0; j < spriteCount; j++) {
            const sprite = new THREE.Sprite(spriteMat.clone());
            const size = 3 + Math.random() * 3;
            sprite.scale.set(size, size * 1.5, 1);
            sprite.position.set(
                (Math.random() - 0.5) * 2,
                wf.y - j * 2 - Math.random() * 2,
                (Math.random() - 0.5) * 2
            );
            sprite.userData.baseY = sprite.position.y;
            sprite.userData.speed = 1 + Math.random() * 2;
            sprite.userData.baseOpacity = 0.3 + Math.random() * 0.3;
            group.add(sprite);
        }

        // Mist ring at bottom
        const mistGeo = new THREE.SphereGeometry(4, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
        const mistMat = new THREE.MeshStandardMaterial({
            color: 0xcce5ff,
            transparent: true,
            opacity: 0.25,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        const mist = new THREE.Mesh(mistGeo, mistMat);
        mist.position.y = wf.y - wf.dropHeight;
        mist.scale.set(1.5, 0.5, 1.5);
        group.add(mist);

        parentGroup.add(group);
        return group;
    }

    /**
     * Animate waterfall particles — cascading motion + shimmer.
     */
    static animate(waterfallGroups, time) {
        for (const group of waterfallGroups) {
            for (const child of group.children) {
                if (child.isSprite) {
                    // Gentle shimmer
                    child.material.opacity =
                        child.userData.baseOpacity *
                        (0.7 + 0.3 * Math.sin(time * child.userData.speed + child.position.x));
                    // Subtle drift
                    child.position.x += Math.sin(time * 2 + child.position.y) * 0.003;
                }
            }
        }
    }
}
