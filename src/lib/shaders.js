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
uniform float uTime;
uniform float uIdleAmount;
uniform float uMicroDriftEnabled;
uniform float uNoiseFieldEnabled;
uniform float uMicroDriftStrength;
uniform float uNoiseFieldStrength;
uniform vec2 uGridStep;

varying vec3 vColor;
varying float vAlpha;

float hash(float n) {
  return fract(sin(n) * 43758.5453123);
}

float hash2(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash2(i);
  float b = hash2(i + vec2(1.0, 0.0));
  float c = hash2(i + vec2(0.0, 1.0));
  float d = hash2(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

void main() {
  float t = clamp(uMorph, 0.0, 1.0);
  float eased = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);

  vec2 q0 = mix(aPosition0, aControl, eased);
  vec2 q1 = mix(aControl, aPosition1, eased);
  vec2 pos = mix(q0, q1, eased);

  float both = aPresence0 * aPresence1;
  float leaving = aPresence0 * (1.0 - aPresence1);
  float entering = (1.0 - aPresence0) * aPresence1;
  float leaveMask = 1.0 - smoothstep(0.18, 0.96, eased);
  float enterMask = smoothstep(0.04, 0.82, eased);

  vAlpha = both + leaving * leaveMask + entering * enterMask;
  vColor = both > 0.5 ? mix(aColor0, aColor1, eased) : (aPresence1 > 0.5 ? aColor1 : aColor0);

  vec2 seed = both > 0.5 ? mix(aPosition0, aPosition1, 0.5) : (aPresence1 > 0.5 ? aPosition1 : aPosition0);
  vec2 idleOffset = vec2(0.0);

  if (uIdleAmount > 0.001) {
    float driftAmount = uMicroDriftEnabled * uIdleAmount;
    if (driftAmount > 0.0) {
      float phaseX = hash2(seed * 17.13 + vec2(1.2, 4.7)) * 6.2831853;
      float phaseY = hash2(seed * 11.91 + vec2(8.6, 2.3)) * 6.2831853;
      float speedX = 0.34 + hash2(seed * 5.7 + vec2(3.1, 9.2)) * 0.24;
      float speedY = 0.28 + hash2(seed * 8.4 + vec2(6.8, 1.4)) * 0.22;
      vec2 drift = vec2(
        sin(uTime * speedX + phaseX),
        cos(uTime * speedY + phaseY)
      );
      idleOffset += drift * uGridStep * 0.52 * driftAmount * uMicroDriftStrength;
    }

    float noiseAmount = uNoiseFieldEnabled * uIdleAmount;
    if (noiseAmount > 0.0) {
      vec2 fieldCoord = seed / max(uGridStep, vec2(0.0001));
      vec2 nBase = fieldCoord * 0.072 + vec2(uTime * 0.070, -uTime * 0.056);
      float n1 = noise(nBase + vec2(0.0, 13.1));
      float n2 = noise(nBase + vec2(17.8, 4.2));
      vec2 flow = vec2(n1 - 0.5, n2 - 0.5);
      idleOffset += flow * uGridStep * 1.05 * noiseAmount * uNoiseFieldStrength;
    }
  }

  pos += idleOffset;

  vec2 delta = pos - uMouse;
  float correctedDistance = length(vec2(delta.x * uAspect, delta.y));
  float influence = (1.0 - smoothstep(0.0, uRadius, correctedDistance)) * uMouseActive;
  pos = uMouse + delta * (1.0 - influence * uPull);

  gl_Position = vec4(pos, 0.0, 1.0);
  gl_PointSize = max(1.0, uPointSize * uDpr * (1.0 + influence * 0.03));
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
