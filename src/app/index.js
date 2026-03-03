import * as THREE from 'three';
import { BirdController } from '../components/BirdController.js';
import { FollowCamera } from '../components/FollowCamera.js';
import { CloudSystem } from '../components/CloudSystem.js';
import { TerrainManager } from '../components/TerrainManager.js';

// ─── Scene ──────────────────────────────────────────────
const scene = new THREE.Scene();

// Background matches sky sphere bottom color so the edge is invisible
scene.background = new THREE.Color(0xc8e6f5);
scene.fog = new THREE.FogExp2(0xc8e6f5, 0.0022); // match sky sphere bottom color

// ─── Camera ─────────────────────────────────────────────
const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.5,
    2000
);
camera.position.set(0, 25, 30);

// ─── Renderer ───────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap; // fastest shadow type
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
document.body.appendChild(renderer.domElement);

// ─── Lighting ───────────────────────────────────────────
// Warm sunlight
const sunLight = new THREE.DirectionalLight(0xfff4e6, 2.5);
sunLight.position.set(50, 80, 30);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.near = 0.5;
sunLight.shadow.camera.far = 200;
sunLight.shadow.camera.left = -60;
sunLight.shadow.camera.right = 60;
sunLight.shadow.camera.top = 60;
sunLight.shadow.camera.bottom = -60;
scene.add(sunLight);

// Ambient fill
const ambientLight = new THREE.AmbientLight(0x8ec8f0, 0.7);
scene.add(ambientLight);

// Hemisphere (sky blue from above, ground green from below)
const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x556b2f, 0.5);
scene.add(hemiLight);

// ─── Sky Sphere ─────────────────────────────────────────
function createSky() {
    const skyGeo = new THREE.SphereGeometry(800, 32, 32);
    const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
            topColor: { value: new THREE.Color(0x3a8fd4) },
            bottomColor: { value: new THREE.Color(0xc8e6f5) },
            offset: { value: 20 },
            exponent: { value: 0.5 },
        },
        vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
        fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + offset).y;
        gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
      }
    `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);
    return sky;
}
const skySphere = createSky();

// ─── Infinite Terrain ───────────────────────────────────
const terrain = new TerrainManager(scene, 2, 200);

// ─── Bird Controller ────────────────────────────────────
const bird = new BirdController(scene);

// ─── Follow Camera ──────────────────────────────────────
const followCam = new FollowCamera(camera);

// ─── Audio System (Background Music) ────────────────────
const listener = new THREE.AudioListener();
camera.add(listener);

const bgMusic = new THREE.Audio(listener);
const audioLoader = new THREE.AudioLoader();

audioLoader.load('Whispers_of_the_Verdant_Canopy.mp3', (buffer) => {
    bgMusic.setBuffer(buffer);
    bgMusic.setLoop(true);
    bgMusic.setVolume(0.4);
});

let musicStarted = false;
let isMusicMuted = false;

const startMusic = () => {
    if (!musicStarted && bgMusic.buffer && !isMusicMuted) {
        // Resume context if browser suspended it
        if (listener.context.state === 'suspended') {
            listener.context.resume();
        }
        bgMusic.play();
        musicStarted = true;

        // Remove the one-time listeners
        window.removeEventListener('click', startMusic);
        document.getElementById('hud').removeEventListener('mouseenter', startMusic);
        // We evaluate 'keydown' separately now to handle 'M' gracefully
    }
};

window.addEventListener('keydown', (e) => {
    // Start music on first key press (if not started and not manually muted)
    if (!musicStarted && e.code !== 'KeyM') {
        startMusic();
    }

    // Toggle Mute on 'M'
    if (e.code === 'KeyM') {
        if (!bgMusic.buffer) return; // not loaded yet

        if (bgMusic.isPlaying) {
            bgMusic.pause();
            isMusicMuted = true;
        } else {
            if (listener.context.state === 'suspended') {
                listener.context.resume();
            }
            bgMusic.play();
            musicStarted = true; // Mark as started if it was the first interaction
            isMusicMuted = false;
        }
    }
});

window.addEventListener('click', startMusic);
// Also start if they hover over the HUD controls
document.getElementById('hud').addEventListener('mouseenter', startMusic);

// ─── Cloud System ───────────────────────────────────────
const clouds = new CloudSystem(scene, {
    count: 35,
    spread: 600,
    minHeight: 55,
    maxHeight: 180,
    driftSpeed: 2,
});

// ─── Speed HUD ──────────────────────────────────────────
const speedEl = document.createElement('div');
speedEl.id = 'speed-indicator';
speedEl.textContent = 'Speed: 18';
document.body.appendChild(speedEl);

// ─── HUD Controls Animation (GSAP) ──────────────────────
const hud = document.getElementById('hud');
const hudControls = document.getElementById('hud-controls');
const toggleBtnSvg = document.querySelector('#hud-toggle-btn svg');

// Set initial GSAP state
gsap.set(hudControls, {
    y: 20,
    scale: 0.9,
    transformOrigin: "bottom left"
});

hud.addEventListener('mouseenter', () => {
    // Expand instructions
    gsap.to(hudControls, {
        duration: 0.5,
        autoAlpha: 1,      // animates opacity to 1 and visibility to "visible"
        y: 0,
        scale: 1,
        ease: "back.out(1.5)"
    });
    // Spin the icon
    gsap.to(toggleBtnSvg, {
        duration: 0.4,
        rotation: 90,
        ease: "power2.inOut"
    });
});

hud.addEventListener('mouseleave', () => {
    // Collapse instructions
    gsap.to(hudControls, {
        duration: 0.4,
        autoAlpha: 0,
        y: 20,
        scale: 0.9,
        ease: "power2.in"
    });
    // Reset the icon
    gsap.to(toggleBtnSvg, {
        duration: 0.3,
        rotation: 0,
        ease: "power2.inOut"
    });
});

// ─── Animation Loop ─────────────────────────────────────
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05); // cap delta to avoid huge jumps

    // Update bird
    bird.update(delta);

    // Camera follow
    if (bird.ready) {
        followCam.update(bird.pivot, delta);
    }

    // Update clouds (drift + wrap around bird)
    clouds.update(delta, bird.getPosition());

    // Update infinite terrain
    terrain.update(bird.getPosition(), delta);

    // Move sky sphere with bird so horizon stays consistent
    skySphere.position.copy(bird.getPosition());

    // Update sun to follow the bird (so shadows & lighting travel with it)
    sunLight.position.copy(bird.getPosition()).add(new THREE.Vector3(50, 80, 30));
    sunLight.target.position.copy(bird.getPosition());
    sunLight.target.updateMatrixWorld();

    // Speed HUD
    speedEl.textContent = `Speed: ${Math.round(bird.getSpeed())}`;

    renderer.render(scene, camera);
}

animate();

// ─── Resize Handler ─────────────────────────────────────
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Prevent default arrow key scrolling
window.addEventListener('keydown', (e) => {
    if (e.code.startsWith('Arrow')) e.preventDefault();
});
