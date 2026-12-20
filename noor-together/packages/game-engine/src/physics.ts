export interface Point { x: number; y: number }
export interface Rectangle { x: number; y: number; width: number; height: number }
export interface Course { title: string; start: Point; hole: Point; obstacles: Rectangle[] }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export function simulateShot(position: Point, angle: number, power: number, course: Course) {
  let p = { ...position };
  let vx = Math.cos(angle * Math.PI / 180) * power * 2.4;
  let vy = Math.sin(angle * Math.PI / 180) * power * 2.4;
  const path: Point[] = [p];
  const blocked = (x: number, y: number) => course.obstacles.some(r => x >= r.x - 3 && x <= r.x + r.width + 3 && y >= r.y - 3 && y <= r.y + r.height + 3);
  for (let i = 0; i < 480; i++) {
    let x = p.x + vx / 60, y = p.y + vy / 60;
    if (x < 3 || x > 97 || blocked(x, p.y)) { vx *= -0.75; x = p.x; }
    if (y < 3 || y > 157 || blocked(x, y)) { vy *= -0.75; y = p.y; }
    p = { x, y };
    vx *= 0.98; vy *= 0.98;
    if (i % 4 === 0) path.push(p);
    if (distance(p, course.hole) < 5 && Math.hypot(vx, vy) < 55) return { position: course.hole, path: [...path, course.hole], holed: true };
    if (Math.hypot(vx, vy) < 0.5) break;
  }
  const end = { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 };
  return { position: end, path: [...path, end], holed: false };
}
