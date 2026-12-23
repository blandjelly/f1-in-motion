import * as THREE from 'three';

/* ---------- materials shared by the circuit and its surroundings ---------- */
export function makeMaterials(T) {
  const { asphaltT, kerbT, ledT, grassT, garageT, winT } = T;
  const M = {
    asphalt: new THREE.MeshStandardMaterial({ map: asphaltT, roughness: 0.9 }),
    runoff: new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.95 }),
    kerb: new THREE.MeshStandardMaterial({ map: kerbT, roughness: 0.65 }),
    grass: new THREE.MeshStandardMaterial({ color: 0x55665a, map: grassT, roughness: 1 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x575c66, roughness: 0.75, side: THREE.DoubleSide }),
    led: new THREE.MeshBasicMaterial({ map: ledT, color: new THREE.Color(2.4, 2.4, 2.4), side: THREE.DoubleSide, toneMapped: false }),
    pole: new THREE.MeshStandardMaterial({ color: 0x3d414a, roughness: 0.55, metalness: 0.6 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.7, 4.1), toneMapped: false }),
    beam: new THREE.MeshBasicMaterial({ color: 0xfff1d8, transparent: true, opacity: 0.022, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide }),
    stand: new THREE.MeshStandardMaterial({ color: 0x2c2f37, roughness: 0.85, side: THREE.DoubleSide }),
    garage: new THREE.MeshStandardMaterial({ color: 0x15171c, emissive: 0xffffff, emissiveMap: garageT, emissiveIntensity: 1.1, side: THREE.DoubleSide }),
    roof: new THREE.MeshStandardMaterial({ color: 0x1f2228, roughness: 0.7, side: THREE.DoubleSide }),
    pitlane: new THREE.MeshStandardMaterial({ color: 0x33363d, roughness: 0.85 }),
    apron: new THREE.MeshStandardMaterial({ color: 0x5b5d61, roughness: 0.9 }),   /* concrete beside the pit lane */
    white: new THREE.MeshBasicMaterial({ color: 0xe8e8e4 }),
    city: new THREE.MeshStandardMaterial({ color: 0x0c0f16, emissive: 0xffffff, emissiveMap: winT, emissiveIntensity: 1.25, roughness: 0.9 })
  };
  return M;
}
