import { quadtree } from 'd3-quadtree';

function centroid(points) {
  if (!points.length) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const point of points) { x += point.x; y += point.y; }
  return { x: x / points.length, y: y / points.length };
}

function normalize(x, y) {
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length, length };
}

function blendDirection(a, b, weightA = 0.7, weightB = 0.3) {
  return normalize(a.x * weightA + b.x * weightB, a.y * weightA + b.y * weightB);
}

function tangentJitter(index, strength = 1) {
  const phase = index * 2.399963229728653;
  return {
    wave: Math.sin(phase) * 0.5 + Math.cos(phase * 0.7) * 0.5,
    lane: (((index % 7) - 3) / 3) * strength,
    bend: Math.sin(phase * 1.37) * 0.5 + Math.cos(phase * 0.91) * 0.5
  };
}

function makeControl(start, end, laneDirection, flowPerpendicular, index, stepX, stepY, scale = 1) {
  const midpoint = { x: (start.x + end.x) * 0.5, y: (start.y + end.y) * 0.5 };
  const delta = normalize(end.x - start.x, end.y - start.y);
  const travel = Math.max(Math.hypot(end.x - start.x, end.y - start.y), Math.max(stepX, stepY) * 6);
  const motionPerpendicular = { x: -delta.y, y: delta.x };
  const jitter = tangentJitter(index);
  const arc = travel * (0.12 + 0.12 * Math.abs(jitter.bend)) * scale * (jitter.bend >= 0 ? 1 : -1);
  const lane = (stepX + stepY) * 7 * jitter.lane;
  return {
    x: midpoint.x + motionPerpendicular.x * arc + flowPerpendicular.x * lane + laneDirection.x * jitter.wave * stepX * 2.4,
    y: midpoint.y + motionPerpendicular.y * arc + flowPerpendicular.y * lane + laneDirection.y * jitter.wave * stepY * 2.4
  };
}

function nearestNeighborPairs(sourcePoints, targetPoints, flow, perpendicular) {
  const targets = targetPoints.map((point, index) => ({ ...point, index }));
  const tree = quadtree(targets, point => point.x, point => point.y);
  const sourceOrder = sourcePoints.map((_, index) => index).sort((a, b) => {
    const pointA = sourcePoints[a];
    const pointB = sourcePoints[b];
    const projectionA = pointA.x * flow.x + pointA.y * flow.y + (pointA.x * perpendicular.x + pointA.y * perpendicular.y) * 0.22;
    const projectionB = pointB.x * flow.x + pointB.y * flow.y + (pointB.x * perpendicular.x + pointB.y * perpendicular.y) * 0.22;
    return projectionA - projectionB;
  });

  const matched = [];
  const usedSource = new Set();
  const usedTarget = new Set();
  const matchCount = Math.min(sourcePoints.length, targetPoints.length);

  for (const sourceIndex of sourceOrder) {
    if (matched.length >= matchCount) break;
    const source = sourcePoints[sourceIndex];
    const target = tree.find(source.x, source.y);
    if (!target) break;
    matched.push([sourceIndex, target.index]);
    usedSource.add(sourceIndex);
    usedTarget.add(target.index);
    tree.remove(target);
  }

  return {
    matched,
    unmatchedSource: sourcePoints.map((_, index) => index).filter(index => !usedSource.has(index)),
    unmatchedTarget: targetPoints.map((_, index) => index).filter(index => !usedTarget.has(index))
  };
}

export function buildMorphPair(sourceData, targetData, { cols, rows }) {
  const count = Math.max(sourceData.activeCount, targetData.activeCount, 1);
  const position0 = new Float32Array(count * 2);
  const control = new Float32Array(count * 2);
  const position1 = new Float32Array(count * 2);
  const color0 = new Float32Array(count * 3);
  const color1 = new Float32Array(count * 3);
  const presence0 = new Float32Array(count);
  const presence1 = new Float32Array(count);
  const stepX = 2 / Math.max(1, cols);
  const stepY = 2 / Math.max(1, rows);

  const centerA = centroid(sourceData.points);
  const centerB = centroid(targetData.points);
  const globalFlow = normalize(centerB.x - centerA.x, centerB.y - centerA.y);
  const perpendicular = { x: -globalFlow.y, y: globalFlow.x };
  const flowDistance = Math.max(globalFlow.length * 0.95, Math.max(stepX, stepY) * 14);
  const mapping = nearestNeighborPairs(sourceData.points, targetData.points, globalFlow, perpendicular);

  const slots = [
    ...mapping.matched.map(([sourceIndex, targetIndex]) => ({ sourceIndex, targetIndex })),
    ...mapping.unmatchedSource.map(sourceIndex => ({ sourceIndex, targetIndex: null })),
    ...mapping.unmatchedTarget.map(targetIndex => ({ sourceIndex: null, targetIndex }))
  ];

  for (let index = 0; index < count; index += 1) {
    const slot = slots[index] || { sourceIndex: null, targetIndex: null };
    const sourcePoint = slot.sourceIndex == null ? null : sourceData.points[slot.sourceIndex];
    const targetPoint = slot.targetIndex == null ? null : targetData.points[slot.targetIndex];
    const normalizedIndex = count <= 1 ? 0 : index / (count - 1);
    const sourceAnchor = sourceData.points[Math.min(sourceData.activeCount - 1, Math.floor(normalizedIndex * Math.max(0, sourceData.activeCount - 1)))] || targetPoint;
    const targetAnchor = targetData.points[Math.min(targetData.activeCount - 1, Math.floor(normalizedIndex * Math.max(0, targetData.activeCount - 1)))] || sourcePoint;

    let start = sourcePoint;
    let end = targetPoint;
    let laneDirection = globalFlow;
    let curveScale = 0.9;

    if (!sourcePoint && targetPoint) {
      const radial = normalize(targetPoint.x - centerB.x, targetPoint.y - centerB.y);
      laneDirection = blendDirection(globalFlow, radial, 0.74, 0.26);
      const jitter = tangentJitter(index);
      const ghost = {
        x: targetPoint.x - laneDirection.x * flowDistance + perpendicular.x * jitter.lane * stepX * 10 + laneDirection.x * jitter.wave * stepX * 4,
        y: targetPoint.y - laneDirection.y * flowDistance + perpendicular.y * jitter.lane * stepY * 10 + laneDirection.y * jitter.wave * stepY * 4
      };
      start = {
        x: sourceAnchor.x + (ghost.x - sourceAnchor.x) * 0.58,
        y: sourceAnchor.y + (ghost.y - sourceAnchor.y) * 0.58,
        color: targetPoint.color
      };
      curveScale = 1.35;
    } else if (sourcePoint && !targetPoint) {
      const radial = normalize(sourcePoint.x - centerA.x, sourcePoint.y - centerA.y);
      laneDirection = blendDirection(globalFlow, radial, 0.74, 0.26);
      const jitter = tangentJitter(index + 173);
      const ghost = {
        x: sourcePoint.x + laneDirection.x * flowDistance + perpendicular.x * jitter.lane * stepX * 10 + laneDirection.x * jitter.wave * stepX * 4,
        y: sourcePoint.y + laneDirection.y * flowDistance + perpendicular.y * jitter.lane * stepY * 10 + laneDirection.y * jitter.wave * stepY * 4
      };
      end = {
        x: targetAnchor.x + (ghost.x - targetAnchor.x) * 0.58,
        y: targetAnchor.y + (ghost.y - targetAnchor.y) * 0.58,
        color: sourcePoint.color
      };
      curveScale = 1.35;
    } else if (sourcePoint && targetPoint) {
      laneDirection = blendDirection(globalFlow, normalize(targetPoint.x - sourcePoint.x, targetPoint.y - sourcePoint.y), 0.45, 0.55);
    } else {
      start = end = { x: centerA.x, y: centerA.y, color: [0, 0, 0] };
    }

    const curve = makeControl(start, end, laneDirection, perpendicular, index, stepX, stepY, curveScale);
    const p2 = index * 2;
    const p3 = index * 3;
    position0[p2] = start.x; position0[p2 + 1] = start.y;
    control[p2] = curve.x; control[p2 + 1] = curve.y;
    position1[p2] = end.x; position1[p2 + 1] = end.y;
    color0[p3] = start.color[0]; color0[p3 + 1] = start.color[1]; color0[p3 + 2] = start.color[2];
    color1[p3] = end.color[0]; color1[p3 + 1] = end.color[1]; color1[p3 + 2] = end.color[2];
    presence0[index] = sourcePoint ? 1 : 0;
    presence1[index] = targetPoint ? 1 : 0;
  }

  return { position0, control, position1, color0, color1, presence0, presence1, count };
}
