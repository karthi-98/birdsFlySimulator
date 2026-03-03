import * as THREE from 'three';

export class FollowCamera {
    constructor(camera) {
        this.camera = camera;

        // Offset behind and above the bird (in bird-local space)
        this.offset = new THREE.Vector3(0, 5, 18);

        // Smoothing factor — lower = smoother/laggier, higher = snappier
        this.smoothSpeed = 3.5;

        // Temp vectors
        this._desiredPos = new THREE.Vector3();
        this._lookTarget = new THREE.Vector3();
    }

    /**
     * @param {THREE.Object3D} targetPivot - the bird's pivot object
     * @param {number} delta - frame time in seconds
     */
    update(targetPivot, delta) {
        // Compute the desired camera position:
        // offset rotated by the bird's yaw only (so camera doesn't flip when bird pitches)
        const yawQuat = new THREE.Quaternion();
        yawQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetPivot.rotation.y);

        const rotatedOffset = this.offset.clone().applyQuaternion(yawQuat);
        this._desiredPos.copy(targetPivot.position).add(rotatedOffset);

        // Smooth lerp toward desired position
        const t = 1 - Math.exp(-this.smoothSpeed * delta);
        this.camera.position.lerp(this._desiredPos, t);

        // Look slightly ahead of the bird
        const forwardDir = new THREE.Vector3(0, 0, -8);
        forwardDir.applyQuaternion(yawQuat);
        this._lookTarget.copy(targetPivot.position).add(forwardDir);
        this._lookTarget.y += 1.5; // look slightly above center

        this.camera.lookAt(this._lookTarget);
    }
}
