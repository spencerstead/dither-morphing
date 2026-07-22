export const vertexShader = `
precision highp float;

attribute vec2 aPosition0;
attribute vec2 aControl;
attribute vec2 aPosition1;
attribute vec3 aColor0;
attribute vec3 aColor1;
attribute float aPresence0;
attribute float aPresence1;

uniform float uMorph;
uniform vec2 uMouse;
uniform float uMouseActive;
uniform float uRadius;
uniform float uPull;
uniform float uAspect;
uniform float uPointSize;
uniform float uDpr;

varying vec3 vColor;
varying float vAlpha;

void main() {
  float t = clamp(uMorph, 0.0, 1.0);
  float eased = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);

  vec2 q0 = mix(aPosition0, aControl, eased);
  vec2 q1 = mix(aControl, aPosition1, eased);
  vec2 pos = mix(q0, q1, eased);

  vec2 delta = pos - uMouse;
  float correctedDistance = length(vec2(delta.x * uAspect, delta.y));
  float influence = (1.0 - smoothstep(0.0, uRadius, correctedDistance)) * uMouseActive;
  pos = uMouse + delta * (1.0 - influence * uPull);

  gl_Position = vec4(pos, 0.0, 1.0);
  gl_PointSize = max(1.0, uPointSize * uDpr * (1.0 + influence * 0.03));

  float both = aPresence0 * aPresence1;
  float leaving = aPresence0 * (1.0 - aPresence1);
  float entering = (1.0 - aPresence0) * aPresence1;
  float leaveMask = 1.0 - smoothstep(0.18, 0.96, eased);
  float enterMask = smoothstep(0.04, 0.82, eased);

  vAlpha = both + leaving * leaveMask + entering * enterMask;
  vColor = both > 0.5 ? mix(aColor0, aColor1, eased) : (aPresence1 > 0.5 ? aColor1 : aColor0);
}
`;

export const fragmentShader = `
precision highp float;

varying vec3 vColor;
varying float vAlpha;
uniform float uCircle;

void main() {
  float alpha = vAlpha;
  if (uCircle > 0.5) {
    float distanceFromCenter = length(gl_PointCoord - 0.5);
    alpha *= 1.0 - smoothstep(0.42, 0.5, distanceFromCenter);
  }
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vColor, alpha);
}
`;
