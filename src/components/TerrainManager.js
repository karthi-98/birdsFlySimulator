import * as THREE from 'three';
import { TerrainChunk } from './TerrainChunk.js';

/**
 * TerrainManager — manages the infinite chunk grid around the bird.
 * Loads/recycles chunks as the bird moves between grid cells.
 */
export class TerrainManager {
    constructor(scene, viewRadius = 3, chunkSize = 200) {
        this.scene = scene;
        this.viewRadius = viewRadius;
        this.chunkSize = chunkSize;

        this.chunks = new Map();

        this.lastBirdChunkX = null;
        this.lastBirdChunkZ = null;
    }

    worldToChunk(wx, wz) {
        return {
            cx: Math.floor(wx / this.chunkSize + 0.5),
            cz: Math.floor(wz / this.chunkSize + 0.5),
        };
    }

    update(birdPos, delta) {
        const { cx, cz } = this.worldToChunk(birdPos.x, birdPos.z);

        if (cx !== this.lastBirdChunkX || cz !== this.lastBirdChunkZ) {
            this.lastBirdChunkX = cx;
            this.lastBirdChunkZ = cz;
            this._updateChunkGrid(cx, cz);
        }
    }

    _updateChunkGrid(centerCX, centerCZ) {
        const r = this.viewRadius;
        const neededKeys = new Set();

        for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
                const key = `${centerCX + dx},${centerCZ + dz}`;
                neededKeys.add(key);
            }
        }

        // Remove chunks no longer needed
        for (const [key, chunk] of this.chunks.entries()) {
            if (!neededKeys.has(key)) {
                this.scene.remove(chunk.group);
                chunk.dispose();
                this.chunks.delete(key);
            }
        }

        // Create missing chunks
        for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
                const chunkX = centerCX + dx;
                const chunkZ = centerCZ + dz;
                const key = `${chunkX},${chunkZ}`;

                if (!this.chunks.has(key)) {
                    const chunk = new TerrainChunk(chunkX, chunkZ, this.chunkSize, 64);
                    this.chunks.set(key, chunk);
                    this.scene.add(chunk.group);
                }
            }
        }
    }
}
