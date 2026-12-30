/** The resort keeps its cheerful advertising even as the mascot loses his nerve. */
export function resortSign(c: CanvasRenderingContext2D, title: string, subtitle: string, heat: number) {
  const w = c.canvas.width || 512;
  const h = c.canvas.height || 160;
  c.save();
  c.scale(w / 512, h / 160);

  c.fillStyle = heat > 0.58 ? '#432840' : '#084958';
  c.fillRect(0, 0, 512, 160);
  // Vintage double-rule resort postcard border + corner starburst dots.
  c.strokeStyle = '#ffd372';
  c.lineWidth = 6;
  c.strokeRect(5, 5, 502, 150);
  c.strokeStyle = 'rgba(255, 211, 114, 0.45)';
  c.lineWidth = 2;
  c.strokeRect(13, 13, 486, 134);
  c.fillStyle = '#ffd372';
  for (const [cx, cy] of [
    [22, 22],
    [490, 22],
    [22, 138],
    [490, 138],
  ] as const) {
    c.beginPath();
    c.arc(cx, cy, 4, 0, Math.PI * 2);
    c.fill();
  }

  // Sweating volcano mascot medallion
  c.fillStyle = '#ff7056';
  c.beginPath();
  c.arc(78, 80, 58, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff3ce';
  for (const [x, y, r] of [
    [72, 41, 10],
    [86, 32, 13],
    [105, 29, 8],
  ]) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#74384a';
  c.beginPath();
  c.moveTo(24, 117);
  c.lineTo(59, 51);
  c.lineTo(91, 51);
  c.lineTo(131, 117);
  c.fill();
  c.fillStyle = '#ffb330';
  c.fillRect(57, 49, 36, 7);
  c.fillStyle = '#112439';
  c.fillRect(40, 73, 73, 6);
  for (const x of [48, 80]) {
    c.fillRect(x, 72, 25, 16);
    c.fillStyle = '#88dfd5';
    c.fillRect(x + 4, 75, 10, 4);
    c.fillStyle = '#112439';
  }
  c.strokeStyle = '#fff7dd';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(64, 101);
  c.quadraticCurveTo(77, heat > 0.58 ? 87 : 119, 91, 101);
  c.stroke();

  // Mid-century playful tiki display headline + crisp tracked subtitle
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.save();
  c.translate(318, subtitle ? 53 : 80);
  c.rotate(-0.025);
  c.font = '56px Lilita, "Trebuchet MS", Arial, sans-serif';
  c.fillStyle = 'rgba(17, 20, 36, 0.55)';
  c.fillText(title, 3, 4, 344);
  c.fillStyle = '#fff4ce';
  c.fillText(title, 0, 0, 344);
  c.restore();

  if (subtitle) {
    c.fillStyle = '#ffd576';
    c.font = '900 32px Nunito, "Trebuchet MS", Arial, sans-serif';
    c.fillText(subtitle, 318, 114, 344);
  }
  c.restore();
}
