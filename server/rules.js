import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { integer,check,dateNumber } from './core.js';

// Execute only the project's trusted pure functions, exactly as tools/verify.mjs does.
// Never evaluate a submitted board, puzzle, saved snapshot or player code.
const source=readFileSync(new URL('../game.js',import.meta.url),'utf8');
const context={};
const end=source.indexOf('})(typeof window');
if(end<0)throw Error('Puzzle module missing');
runInNewContext(source.slice(0,source.indexOf('\n',end)),context);
runInNewContext(readFileSync(new URL('../journeys.js',import.meta.url),'utf8'),context);
export const {Puzzle,Journeys}=context;

export const archiveStart=dateNumber(Date.UTC(2026,11,12));
export function puzzleFor(state,{mode,n,day},now){
 const today=dateNumber(now);
 switch(mode){
  case 'campaign':{
   check(integer(n,1,Puzzle.levels.length),'campaign_order');
   const l=Puzzle.levels[n-1];
   return state.rescues.includes(n)&&l.fragile?{...l,fragile:{...l.fragile,limit:l.fragile.limit+3}}:l;
  }
  case 'daily':check(day===today,'wrong_day');return Puzzle.daily(day);
  case 'archive':
   check(integer(day,archiveStart,today-1)&&(state.archive.includes(day)||state.dailyWins.includes(day)||state.clubUntil>now),'closed_archive');
   return Puzzle.daily(day);
  case 'night':
   check(integer(n,1,state.night+1)&&state.best.every(Boolean),'night_locked');
   return Journeys.night(Puzzle,n);
  case 'weekly':
   check(day===Journeys.monday(today)&&integer(n,1,6),'wrong_week');
   return Journeys.weekly(Puzzle,day,n);
  default:check(false,'mode');
 }
}
export function proof(level,history,failure=false){
 check(typeof history==='string'&&history.length>0&&history.length<=4096&&/^[012]+$/.test(history),'history');
 const outcome=Puzzle.replay(level,history);
 check(outcome.valid&&(failure?outcome.failed:!outcome.failed&&outcome.state===level.goal),'invalid_result');
 return outcome.moves;
}
