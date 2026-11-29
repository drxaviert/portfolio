/**
 * The About page's placeholder sketch. It is a string on purpose: P5Sketch runs
 * it and prints it. To swap in another sketch, replace this string.
 */
export const ABOUT_SKETCH = `(p, env) => {
  const dots = [];
  p.setup = () => {
    p.createCanvas(env.width(), env.height());
    for (let i = 0; i < 140; i++) {
      dots.push({ x: p.random(), y: p.random(), t: p.random(1000) });
    }
  };
  p.draw = () => {
    p.clear();
    p.drawingContext.fillStyle = env.css("--primary");
    for (const d of dots) {
      const n = p.noise(d.t + p.frameCount * 0.004);
      let x = (d.x + (n - 0.5) * 0.12) * p.width;
      let y = (d.y + (p.noise(d.t + 99, p.frameCount * 0.004) - 0.5) * 0.12) * p.height;
      const gap = p.dist(x, y, p.mouseX, p.mouseY);
      if (gap < 90) {
        x += ((x - p.mouseX) / gap) * (90 - gap) * 0.5;
        y += ((y - p.mouseY) / gap) * (90 - gap) * 0.5;
      }
      p.circle(x, y, 3 + n * 5);
    }
  };
}`;
