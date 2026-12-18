import assert from 'node:assert/strict';
import {cards,newRound,answer,keyboardCombo} from '../src/chrome-shortcuts.mjs';
import {gameKey} from '../src/cloud-state.mjs';
assert.equal(cards.length,75);
assert.equal(new Set(cards.map(([q])=>q)).size,75);
assert.equal(new Set(cards.map(([,a])=>a)).size,75);
assert(gameKey('chrome-shortcuts:v1'));
const round=newRound('2026-12-17');
assert.equal(keyboardCombo({ctrlKey:true,code:'Tab'}),'Ctrl+Tab');
assert.equal(keyboardCombo({ctrlKey:true,shiftKey:true,code:'Tab'}),'Ctrl+Shift+Tab');
assert.equal(keyboardCombo({ctrlKey:true,code:'Digit5'}),'Ctrl+5');
assert.equal(keyboardCombo({ctrlKey:true,code:'KeyL',key:'λ'}),'Ctrl+L');
assert.equal(keyboardCombo({ctrlKey:true,code:'Equal'}),'Ctrl++');
const pending=new Set(['Ctrl']);
assert.equal(keyboardCombo({code:'Tab'},pending),'Ctrl+Tab');
assert.equal(keyboardCombo({code:'Tab',shiftKey:true},pending),'Ctrl+Shift+Tab');
assert.equal(keyboardCombo({code:'Tab'},['Shift','Ctrl']),'Ctrl+Shift+Tab');
assert.equal(keyboardCombo({code:'Digit5'},pending),'Ctrl+5');
assert.equal(keyboardCombo({code:'Tab'}),'Tab');
assert.deepEqual([...pending],['Ctrl']);
for(const [index,[question,primary,...alternatives]] of cards.entries()){
 assert.equal(round.index,index);
 assert.equal(answer(round,'Wrong').delta,-1);
 assert.equal(answer(round,'Wrong').delta,0);
 assert.equal(round.index,index);
 assert.equal(answer(round,primary).delta,0);
 assert.equal(round.correcting,false);
 for(const key of [primary,...alternatives]){
  const trial=newRound(round.day);trial.index=index;
  assert.equal(answer(trial,key).delta,1,question);
 }
}
assert.equal(round.points,-75);assert.equal(round.index,0);
assert.equal(new Set(round.order).size,75);
assert.equal(newRound('2026-12-18').points,0);
console.log('All 75 shortcuts, alternatives, scoring, correction and reshuffle passed.');
