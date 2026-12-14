export type Role = 'friend'|'house'|'car'|'sunny'|'storm'|'balloon'|'food'|'fish'|'star'|'heart'|'tree'|'butterfly'|'plane'|'flower'|'cat'|'rabbit'|'bear';
export type Motion = 'drive'|'swim'|'fly'|'walk';
export interface Cutout {
  pixels: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
  strokes?: Uint8Array;
  toy?: boolean;
  style?: Motion;
  name?: string;
  role?: Role;
}
export interface Photo { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> }
export type Point = [number,number];
export type Surface = 'sky'|'ball'|null;
export interface Screen { x:number; y:number; w:number; h:number }
export interface Hero {id:number; screen:Screen}
export type Game = keyof typeof import('./quests.js').quests;
export interface Target {
  id:number; x:number; y:number; r:number; age:number; angle:number; phase:number; color:number;
  kind:Game|'answer'|'balloon'|'star'; vx:number; vy:number; floor:number; rest:number;
  kick?:boolean; leader?:number; beat?:boolean; cloud?:boolean; correct?:boolean;
  label?:string; actor?:number; wrong?:number;
}
export interface ScoreEvent { actor:number; kind:Target['kind']; win:boolean; color?:number }
