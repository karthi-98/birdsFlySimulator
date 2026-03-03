import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// URL for the Stork GLB model from Three.js examples
const BIRD_MODEL_URL =
    'https://threejs.org/examples/models/gltf/Stork.glb';

export class BirdController {
    constructor(scene) {
        this.scene = scene;

        // Bird container — we'll parent the loaded model to this
        this.pivot = new THREE.Object3D();
        this.pivot.position.set(0, 20, 0);
        scene.add(this.pivot);

        // State
        this.model = null;
        this.mixer = null;
        this.ready = false;

        // Movement parameters
        this.baseSpeed = 18;      // units/sec forward speed
        this.speed = this.baseSpeed;
        this.maxSpeed = 50;
        this.minSpeed = 6;
        this.pitchSpeed = 1.8;    // rad/sec
        this.yawSpeed = 1.6;      // rad/sec
        this.verticalSpeed = 12;  // units/sec ascend/descend

        // Keyboard state
        this.keys = {};
        this._onKeyDown = (e) => { this.keys[e.code] = true; };
        this._onKeyUp = (e) => { this.keys[e.code] = false; };
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);

        // Load the model
        this._loadModel();
    }

    _loadModel() {
        const loader = new GLTFLoader();
        loader.load(
            BIRD_MODEL_URL,
            (gltf) => {
                this.model = gltf.scene;

                // Scale the bird to a reasonable size
                this.model.scale.set(0.08, 0.08, 0.08);

                // Rotate so the bird faces forward (-Z)
                this.model.rotation.y = Math.PI;

                // Enable shadow casting
                this.model.traverse((child) => {
                    if (child.isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });

                this.pivot.add(this.model);

                // Animation — wing flapping
                if (gltf.animations && gltf.animations.length > 0) {
                    this.mixer = new THREE.AnimationMixer(this.model);
                    const clip = gltf.animations[0];
                    const action = this.mixer.clipAction(clip);
                    action.play();
                }

                this.ready = true;

                // Hide loading screen
                const loadingEl = document.getElementById('loading');
                if (loadingEl) loadingEl.classList.add('hidden');
            },
            undefined,
            (err) => {
                console.error('Failed to load bird model:', err);
                // Fallback: create a simple bird-like shape
                this._createFallbackBird();
            }
        );
    }

    _createFallbackBird() {
        // Cone body + two flat wing planes
        const bodyGeo = new THREE.ConeGeometry(0.4, 2, 8);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5 });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.rotation.x = Math.PI / 2;

        const wingGeo = new THREE.PlaneGeometry(3, 0.8);
        const wingMat = new THREE.MeshStandardMaterial({
            color: 0xdddddd,
            side: THREE.DoubleSide,
        });
        const leftWing = new THREE.Mesh(wingGeo, wingMat);
        leftWing.position.set(-1.5, 0, 0);
        leftWing.rotation.z = 0.15;

        const rightWing = new THREE.Mesh(wingGeo, wingMat);
        rightWing.position.set(1.5, 0, 0);
        rightWing.rotation.z = -0.15;

        const birdGroup = new THREE.Group();
        birdGroup.add(body, leftWing, rightWing);
        this.pivot.add(birdGroup);
        this.model = birdGroup;

        this.ready = true;
        const loadingEl = document.getElementById('loading');
        if (loadingEl) loadingEl.classList.add('hidden');
    }

    update(delta) {
        if (!this.ready) return;

        // Update animation mixer
        if (this.mixer) {
            // Speed up wing flap animation relative to flight speed
            const animSpeed = THREE.MathUtils.mapLinear(this.speed, this.minSpeed, this.maxSpeed, 0.6, 2.5);
            this.mixer.update(delta * animSpeed);
        }

        // --- Rotation controls (Arrow Keys) ---
        // Pitch: Up arrow = climb (nose up), Down arrow = dive (nose down)
        // Spring-based: tilts while held, returns to level when released
        let targetPitch = 0;
        if (this.keys['ArrowUp']) targetPitch = Math.PI / 4;    // nose up (climb)
        if (this.keys['ArrowDown']) targetPitch = -Math.PI / 4; // nose down (dive)
        this.pivot.rotation.x = THREE.MathUtils.lerp(
            this.pivot.rotation.x,
            targetPitch,
            5 * delta
        );

        // Yaw: Left arrow = turn left, Right arrow = turn right
        if (this.keys['ArrowLeft']) {
            this.pivot.rotation.y += this.yawSpeed * delta;
        }
        if (this.keys['ArrowRight']) {
            this.pivot.rotation.y -= this.yawSpeed * delta;
        }

        // Bank (tilt) when turning — cosmetic roll
        let targetRoll = 0;
        if (this.keys['ArrowLeft']) targetRoll = 0.4;
        if (this.keys['ArrowRight']) targetRoll = -0.4;
        this.pivot.rotation.z = THREE.MathUtils.lerp(
            this.pivot.rotation.z,
            targetRoll,
            5 * delta
        );

        // --- Speed Controls (W to accelerate, S to decelerate) ---
        if (this.keys['KeyW']) {
            this.speed += 20 * delta;
        } else if (this.keys['KeyS']) {
            this.speed -= 20 * delta;
        }

        // Clamp speed to min/max bounds
        this.speed = THREE.MathUtils.clamp(this.speed, this.minSpeed, this.maxSpeed);

        // --- Move forward in the bird's facing direction ---
        const forward = new THREE.Vector3(0, 0, -1);
        forward.applyQuaternion(this.pivot.quaternion);
        this.pivot.position.addScaledVector(forward, this.speed * delta);

        // Keep above ground level (y >= 1)
        if (this.pivot.position.y < 1) {
            this.pivot.position.y = 1;
        }
    }

    /** Returns the bird's world position */
    getPosition() {
        return this.pivot.position;
    }

    /** Returns the bird's quaternion for camera alignment */
    getQuaternion() {
        return this.pivot.quaternion;
    }

    /** Returns current speed */
    getSpeed() {
        return this.speed;
    }

    dispose() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
    }
}
