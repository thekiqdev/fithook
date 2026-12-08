import {test} from 'node:test';
import assert from 'node:assert/strict';
import {maskWhatsApp,whatsappDigits} from '../public/whatsapp.js';

test('máscara progressiva preserva números com DDD e código internacional',()=>{
  let value='';
  for(const digit of '11987654321')value=maskWhatsApp(value+digit);
  assert.equal(value,'(11) 98765-4321');
  assert.equal(maskWhatsApp('(11) 98765-432'),'(11) 9876-5432');
  assert.equal(maskWhatsApp('551132109876'),'+55 (11) 3210-9876');
  for(const number of ['+55 (21) 98765-4321','55987654321','+1 (202) 555-0128']){
    assert.ok(whatsappDigits(number));
    assert.equal(whatsappDigits(maskWhatsApp(number)),whatsappDigits(number));
  }
  assert.equal(whatsappDigits(maskWhatsApp('11987')),'');
});
