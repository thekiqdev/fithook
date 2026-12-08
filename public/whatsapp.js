const compact = value => value.trim().replace(/[\s().-]/g,'');

export function whatsappDigits(value) {
  if (typeof value!=='string' || value.length>40) return '';
  const number=compact(value);
  if (/^\+?55[1-9]\d{9,10}$/.test(number)) return number.replace('+','');
  if (/^[1-9]\d{9,10}$/.test(number)) return '55'+number;
  if (!number.startsWith('+55') && /^\+[1-9]\d{7,14}$/.test(number)) return number.slice(1);
  return '';
}

export function maskWhatsApp(value) {
  const number=compact(value);
  if (!/^\+?\d*$/.test(number)) return value;
  const brazilPrefix=number.startsWith('+55') || /^55\d{10,11}$/.test(number);
  if (number.startsWith('+') && !brazilPrefix) return number;
  const digits=brazilPrefix?number.replace(/^\+?55/,''):number;
  const prefix=brazilPrefix?'+55':'';
  if (!digits) return prefix;
  if (digits.length>11) return number;
  const area=digits.slice(0,2), local=digits.slice(2), split=local.length>8?5:4;
  const subscriber=local.slice(0,split)+(local.length>split?'-'+local.slice(split):'');
  return (prefix?prefix+' ':'')+'('+area+(local?') '+subscriber:'');
}
