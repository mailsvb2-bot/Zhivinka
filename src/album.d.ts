import type {Cutout} from './types.js';
export function shelf(action:'list'|'import',key?:null,items?:Cutout[]):Promise<Cutout[]>;
export function sprite(item:Cutout):HTMLCanvasElement;
