'use strict';
const BowSchedule = (() => {
const normStr = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
function scheduleCategory(text,client) {
 const t=normStr(text), scope=normStr(client.service+' '+(client.project?.description||''));
 if(/stories|story|feed|reels|carrossel|postagem|social media/.test(t))return 'Social Media';
 if(/landing|\blp\b/.test(t))return 'Landing Page';
 if(/identidade|logotipo|logo|branding|manual de marca/.test(t))return 'Identidade Visual';
 if(/website|site|pagina|front.end|back.end/.test(t))return 'Website';
 if(/social|stories|feed/.test(scope))return 'Social Media';
 if(/landing|\blp\b/.test(scope))return 'Landing Page';
 if(/identidade|branding|logo/.test(scope))return 'Identidade Visual';
 return 'Escopo do projeto';
}
function parseProjectSchedule(raw, baseYear, client) {
  const entries = [], invalid = [], pending = [];
  const dateToken = String.raw`\d{1,2}/\d{1,2}(?:/\d{4}|/\d{2}(?!\d))?`;
  const weekday = String.raw`(?:(?:seg|ter|qua|qui|sex|s[áa]b|dom)(?:unda(?:-feira)?|ça(?:-feira)?|rta(?:-feira)?|nta(?:-feira)?|ta(?:-feira)?|ado|ingo)?\.?\s+)?`;
  const dateList = new RegExp(`^(${weekday}${dateToken}(?:\\s*(?:,\\s*(?:e\\s+)?|e\\s+)${weekday}${dateToken})*)\\s*[·|•]\\s*(.+)$`, 'i');
  const legacy = new RegExp(`^(${dateToken})\\s*[-–—:]\\s*(.+)$`);
  const timeToken = String.raw`\d{1,2}(?:h\d{0,2}|:\d{2})(?!\w)`;
  const timed = new RegExp(`(?:^|\\s)(?:[aàá]s\\s+)?(${timeToken})\\s*:\\s*`, 'gi');
  let year = baseYear, previousMonth = null;
  const range = raw.match(/^\s*\*{0,2}De\s+\d{1,2}\/(\d{1,2})\s+a\s+\d{1,2}\/(\d{1,2})\/(\d{4})\b/im);
  if (range) year = Number(range[3]) - Number(+range[1] > +range[2]);

  const reviewDays = new Set();
  for (const line of raw.split(/\r?\n/)) {
    if (!/confirme o expediente/.test(normStr(line))) continue;
    for (const match of line.matchAll(/(?:\b(\d{1,2})\s+e\s+)?(\d{1,2})\/(\d{1,2})\b/g)) {
      for (const day of [match[1], match[2]].filter(Boolean)) reviewDays.add(day.padStart(2, '0') + '/' + match[3].padStart(2, '0'));
    }
  }

  function parseTime(token) {
    const [hour, minute = ''] = token.toLowerCase().split(/[h:]/);
    if (+hour > 23 || +minute > 59 || (minute && minute.length !== 2)) return null;
    return `${hour.padStart(2, '0')}:${(minute || '00')}`;
  }

  raw.split(/\r?\n/).forEach((line, index) => {
    const clean = line.trim().replace(/^[-*+]\s+/, '').replace(/\*\*|__/g, '').trim();
    if (!clean || /^#{1,6}\s/.test(clean) || /^de\s+\d{1,2}\//i.test(clean)) return;
    const markdownMatch = clean.match(dateList);
    const match = markdownMatch || clean.match(legacy);
    if (!match) {
      // Editorial guidance has no leading date. Report malformed dated rows.
      if (new RegExp(`^${weekday}\\d{1,2}/`, 'i').test(clean)) invalid.push(index + 1);
      return;
    }
    const dateStrings = [...match[1].matchAll(new RegExp(dateToken, 'g'))].map(m => m[0]);
    let rowYear = year, rowMonth = previousMonth, bad = false;
    const dates = dateStrings.map(value => {
      const [day, month, explicitYear] = value.split('/').map(Number);
      if (explicitYear !== undefined) rowYear = explicitYear < 100 ? 2000 + explicitYear : explicitYear;
      else if (rowMonth === 12 && month === 1) rowYear++;
      rowMonth = month;
      const date = new Date(rowYear, month - 1, day);
      if (date.getFullYear() !== rowYear || date.getMonth() !== month - 1 || date.getDate() !== day) bad = true;
      return `${rowYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    });
    const body = match[2].trim();
    let slots;
    if (markdownMatch) {
      const markers = [...body.matchAll(timed)];
      if (!markers.length || markers[0].index !== 0) bad = true;
      slots = markers.map((marker, i) => ({
        time: parseTime(marker[1]),
        title: body.slice(marker.index + marker[0].length, markers[i + 1]?.index).trim()
      }));
    } else {
      const times = [...body.matchAll(new RegExp(`\\b${timeToken}`, 'gi'))].map(m => parseTime(m[0]));
      slots = [...new Set(times.length ? times : [''])].map(time => ({time, title: body}));
    }
    if (bad || slots.some(slot => slot.time === null || !slot.title)) {
      invalid.push(index + 1);
      return;
    }
    year = rowYear;
    previousMonth = rowMonth;
    for (const date of dates) {
      for (const {title, time} of slots) {
        // A row may cover several days, with only the holiday needing review.
        const condition = normStr(title);
        const monthDay = date.slice(5).split('-').reverse().join('/');
        const conditional = /se (?:a loja )?estiver abert[ao]/.test(condition)
          || (/atendimento confirmado/.test(condition) && (!reviewDays.size || reviewDays.has(monthDay)));
        const contentType = title.match(/^(Stories?|Feed|Reels?|Carrossel(?: de fotos)?)/i)?.[1]
          || (/^repost nos stories/i.test(title) ? 'Stories' : /^arte individual/i.test(title) ? 'Feed' : '');
        const entry = {
          title, date, time, contentType,
          category: contentType ? 'Social Media' : scheduleCategory(title, client),
          notes: 'Importado via Cronograma: ' + line.trim()
        };
        (conditional ? pending : entries).push(entry);
      }
    }
  });
  return {entries, invalid, pending};
}
return { parse: parseProjectSchedule };
})();
if (typeof module === 'object') module.exports = BowSchedule;
