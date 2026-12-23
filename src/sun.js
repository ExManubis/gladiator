import { SUN } from './spec.js';
// Direction towards the sun in the model's axes. The model's east (+x) lies at the bearing axisBearing.
export function sunDirection() {
  const a = ((SUN.azimuth - SUN.axisBearing) * Math.PI) / 180, e = (SUN.elevation * Math.PI) / 180;
  return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
}
