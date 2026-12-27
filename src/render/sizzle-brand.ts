/** The resort keeps its cheerful advertising even as the mascot loses his nerve. */
export function resortSign(c: CanvasRenderingContext2D, title: string, subtitle: string, heat: number) {
  const h = 160;
  c.fillStyle = heat > 0.58 ? '#432840' : '#084958';
  c.fillRect(0, 0, 512, h);
  c.strokeStyle = '#ffd372';
  c.lineWidth = 6;
  c.strokeRect(5, 5, 502, h - 10);
  c.fillStyle = '#ff7056';
  c.beginPath();
  c.arc(78, 80, 60, 0, Math.PI * 2);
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
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#fff4ce';
  c.font = 'italic 900 53px Trebuchet MS, Arial, sans-serif';
  c.fillText(title, 319, 50, 351);
  c.fillStyle = '#ffd576';
  c.font = 'bold 39px Trebuchet MS, Arial, sans-serif';
  c.fillText(subtitle, 319, 111, 350);
}
