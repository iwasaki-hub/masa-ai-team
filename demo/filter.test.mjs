import test from 'node:test'
import assert from 'node:assert/strict'
import {filterTasks} from './filter.mjs'
const tasks=Object.freeze(['会議','買い物','定例会','ABC'].map(title=>Object.freeze({title})))
for(const [query,ids] of [['会',[0,2]],['  abc ',[3]],['AbC',[3]],['未登録',[]],['　 ',[0,1,2,3]],['',[0,1,2,3]]]){
 test(JSON.stringify(query),()=>assert.deepEqual(filterTasks(tasks,query),ids.map(i=>tasks[i])))
}
