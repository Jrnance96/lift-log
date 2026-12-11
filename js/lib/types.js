// JSDoc type definitions shared across modules. Exports nothing at runtime.

/** @typedef {{min:number, max:number, step:number}} Equipment */
/** @typedef {{id:string, name:string, aliases:string[], measure:'reps'|'time', load:'dumbbell'|'bodyweight'|'band'}} Exercise */
/** @typedef {{exerciseId:string, sets:number, repMin?:number, repMax?:number, seconds?:number, hold?:boolean}} Item */
/** @typedef {{id:string, name:string, items:Item[]}} Day */
/** @typedef {{id:string, name:string, source?:string, weeks?:number, days:Day[], createdAt:string, origin:'pdf'|'ai'|'manual', schedule?:Session[], weekNotes?:string[]}} Program */
/** A dated entry in a plan. @typedef {{date:string, type:'lift'|'run'|'rest', dayId?:string, title?:string, detail?:string, miles?:number, maxSets?:number, halfSets?:boolean}} Session */
/** @typedef {{id:string, date:string, forDate?:string, miles:number, seconds?:number|null, effort?:number|null, avgHr?:number|null, calories?:number|null, note?:string, source:'manual'|'claude', loggedAt:string}} Run */
/** @typedef {{weight?:number|null, reps?:number|null, seconds?:number|null, done:boolean, doneAt?:string|null}} SetLog */
/** @typedef {{exerciseId:string, exerciseName:string, item?:Item, sets:SetLog[]}} Entry */
/** @typedef {{id:string, startedAt:string, finishedAt?:string, programId?:string, programName?:string, dayIndex?:number, dayName?:string, week?:number, scheduleDate?:string, entries:Entry[], note?:string, bodyWeightKg?:number, watchCalories?:number|null}} Workout */
/** @typedef {{units:'lb'|'kg', dumbbell:Equipment, activeProgramId:string|null, nextDayIndex:number, programDaysDone:number, lastBackupAt:string|null, bodyWeightKg:number|null}} Settings */
/** @typedef {{exercises:Exercise[], programs:Program[], workouts:Workout[], runs:Run[], settings:Settings, draft:Workout|null, restoreSnapshot:object|null}} State */
/** @typedef {{kind:'none'|'drop'|'maxed'|'up'|'hold', weight:number|null, reps:number[]|null, seconds:number[]|null, flag:'maxed'|'band'|null}} Target */

export {};
