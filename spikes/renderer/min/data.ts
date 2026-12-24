// Shared by every minimal build (and by the no-library baseline, so its cost can be subtracted).
import { EDGE_COLORS, KIND_COLORS, generate, hexToRgb01 } from '../src/gen';

export const data = generate(3000, 10000);
export { EDGE_COLORS, KIND_COLORS, hexToRgb01 };
export const container = document.getElementById('graph') as HTMLDivElement;
