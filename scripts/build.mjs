import {buildWorker} from './build-worker.mjs';
import {buildPilotBoard} from './pilot-board.mjs';
import {cpSync,mkdirSync} from 'node:fs';
mkdirSync('dist',{recursive:true});
cpSync('public','dist',{recursive:true});
buildPilotBoard();
buildWorker();
