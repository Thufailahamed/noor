import { Group, Mesh, MeshStandardMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Hinged journal. All dimensions are relative to the same ground plane as Lulu.
export function journal() {
  const root = new Group(),
    hinge = new Group();
  const leather = new MeshStandardMaterial({ color: 0x11665d });
  const paper = new MeshStandardMaterial({ color: 0xffedc1 });
  const gold = new MeshStandardMaterial({ color: 0xffc14a, metalness: 0.29, roughness: 0.4 });
  function part(parent, material, x, y, z, w, h, d) {
    const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.009), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  root.add(hinge);
  hinge.position.set(-0.19, 0.113, 0);
  part(root, leather, 0, 0.016, 0, 0.39, 0.032, 0.47);
  part(root, leather, -0.182, 0.067, 0, 0.041, 0.126, 0.47);
  part(root, paper, 0.01, 0.067, 0, 0.346, 0.072, 0.438);
  part(root, gold, 0.052, 0.065, 0.232, 0.054, 0.01, 0.083);
  part(hinge, leather, 0.19, 0.011, 0, 0.39, 0.032, 0.47);
  part(hinge, paper, 0.195, -0.012, 0, 0.353, 0.013, 0.432);
  for (const x of [0.027, 0.351]) part(hinge, gold, x, 0.028, 0, 0.009, 0.005, 0.402);
  for (const z of [-0.197, 0.197]) part(hinge, gold, 0.19, 0.028, z, 0.332, 0.005, 0.009);
  for (const a of [0, Math.PI / 4]) part(hinge, gold, 0.19, 0.032, 0, 0.113, 0.007, 0.113).rotation.y = a;
  part(hinge, leather, 0.19, 0.039, 0, 0.071, 0.01, 0.071).rotation.y = Math.PI / 4;
  root.rotation.set(0.48, -0.36, 0);
  return { root, hinge };
}
