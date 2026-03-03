import * as THREE from 'three';

/**
 * Premium CloudSystem — soft billboarded cloud sprites with procedural textures,
 * warm sunlit highlights, cool shadow tones, and multi-layer depth.
 */
export class CloudSystem {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.group = new THREE.Group();
        scene.add(this.group);

        // Configuration
        this.count = options.count ?? 80;
        this.spread = options.spread ?? 900;
        this.minHeight = options.minHeight ?? 55;
        this.maxHeight = options.maxHeight ?? 200;
        this.driftSpeed = options.driftSpeed ?? 1.8;

        // Cloud layers for depth
        this.clouds = [];

        // Generate procedural cloud textures (multiple variations)
        this.textures = [
            this._createCloudTexture(256, 0.45),
            this._createCloudTexture(256, 0.55),
            this._createCloudTexture(256, 0.35),
            this._createCloudTexture(192, 0.50),
        ];

        this._generate();
    }

    /**
     * Creates a soft, billowy cloud texture on a canvas.
     * Uses radial gradients with noise-like offsets for organic shapes.
     */
    _createCloudTexture(size, density) {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        // Clear
        ctx.clearRect(0, 0, size, size);

        const cx = size / 2;
        const cy = size / 2;

        // Layer multiple radial gradients for a fluffy look
        const puffs = 6 + Math.floor(Math.random() * 6);
        for (let i = 0; i < puffs; i++) {
            const px = cx + (Math.random() - 0.5) * size * 0.45;
            const py = cy + (Math.random() - 0.5) * size * 0.3;
            const radius = size * (0.15 + Math.random() * 0.25);
            const alpha = density + Math.random() * 0.15;

            const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
            grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
            grad.addColorStop(0.4, `rgba(255, 255, 255, ${alpha * 0.6})`);
            grad.addColorStop(0.7, `rgba(240, 245, 255, ${alpha * 0.25})`);
            grad.addColorStop(1, 'rgba(230, 240, 255, 0)');

            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, size, size);
        }

        // Add a large soft core for solidity
        const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.35);
        coreGrad.addColorStop(0, `rgba(255, 255, 255, ${density * 0.7})`);
        coreGrad.addColorStop(0.5, `rgba(250, 252, 255, ${density * 0.35})`);
        coreGrad.addColorStop(1, 'rgba(240, 248, 255, 0)');
        ctx.fillStyle = coreGrad;
        ctx.fillRect(0, 0, size, size);

        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        return texture;
    }

    /**
     * Creates a single cloud cluster from overlapping billboard sprites.
     */
    _createCloudCluster(tier) {
        const cluster = new THREE.Group();

        // Number of sprite layers per cloud (more = fluffier)
        const layerCount = 4 + Math.floor(Math.random() * 5);

        // Color tint — sunlit tops vs shadowed bottoms
        const sunColor = new THREE.Color().setHSL(0.12, 0.15, 0.98);    // warm white
        const shadowColor = new THREE.Color().setHSL(0.58, 0.20, 0.88);  // cool blue-grey
        const midColor = new THREE.Color().setHSL(0.0, 0.0, 0.97);       // pure bright white

        for (let i = 0; i < layerCount; i++) {
            const tex = this.textures[Math.floor(Math.random() * this.textures.length)];

            const material = new THREE.SpriteMaterial({
                map: tex,
                transparent: true,
                opacity: 0.55 + Math.random() * 0.3,
                depthWrite: false,
                blending: THREE.NormalBlending,
                fog: true,
            });

            // Vertical position determines color tint
            const yNorm = i / layerCount;
            if (yNorm > 0.6) {
                material.color.copy(sunColor);
            } else if (yNorm < 0.3) {
                material.color.copy(shadowColor);
            } else {
                material.color.copy(midColor);
            }

            const sprite = new THREE.Sprite(material);

            // Scatter within the cluster
            const spriteSize = 20 + Math.random() * 35;
            sprite.scale.set(spriteSize, spriteSize * 0.55, 1);
            sprite.position.set(
                (Math.random() - 0.5) * 30,
                (Math.random() - 0.3) * 8,
                (Math.random() - 0.5) * 16
            );

            cluster.add(sprite);
        }

        // Overall cluster scale for variety
        const s = 0.7 + Math.random() * 1.5;
        cluster.scale.set(s, s * 0.6, s);

        return cluster;
    }

    /**
     * Generate all clouds across multiple height tiers.
     */
    _generate() {
        // Three tiers: low wisps, mid cumulus, high cirrus
        const tiers = [
            { count: Math.floor(this.count * 0.25), minH: this.minHeight, maxH: this.minHeight + 30, tier: 'low' },
            { count: Math.floor(this.count * 0.50), minH: this.minHeight + 30, maxH: this.maxHeight - 40, tier: 'mid' },
            { count: Math.floor(this.count * 0.25), minH: this.maxHeight - 40, maxH: this.maxHeight + 60, tier: 'high' },
        ];

        for (const t of tiers) {
            for (let i = 0; i < t.count; i++) {
                const cluster = this._createCloudCluster(t.tier);

                cluster.position.set(
                    (Math.random() - 0.5) * this.spread,
                    t.minH + Math.random() * (t.maxH - t.minH),
                    (Math.random() - 0.5) * this.spread
                );

                cluster.rotation.y = Math.random() * Math.PI * 2;

                this.group.add(cluster);
                this.clouds.push({
                    mesh: cluster,
                    driftOffset: Math.random() * Math.PI * 2,
                    driftMultiplier: 0.6 + Math.random() * 0.8,  // varied wind speeds
                });
            }
        }
    }

    /**
     * Update cloud positions — wind drift + wrap around bird.
     */
    update(delta, birdPos) {
        const halfSpread = this.spread / 2;

        for (const cloud of this.clouds) {
            // Wind drift (slightly varied per cloud)
            cloud.mesh.position.x += this.driftSpeed * cloud.driftMultiplier * delta;

            // Gentle vertical bob
            cloud.mesh.position.y += Math.sin(Date.now() * 0.00025 + cloud.driftOffset) * 0.004;

            // Wrap around bird
            const dx = cloud.mesh.position.x - birdPos.x;
            const dz = cloud.mesh.position.z - birdPos.z;

            if (dx > halfSpread) cloud.mesh.position.x -= this.spread;
            if (dx < -halfSpread) cloud.mesh.position.x += this.spread;
            if (dz > halfSpread) cloud.mesh.position.z -= this.spread;
            if (dz < -halfSpread) cloud.mesh.position.z += this.spread;
        }
    }
}
