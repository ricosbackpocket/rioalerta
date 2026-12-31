import { BY_SLUG } from '../config/regions.js';
import { send, unlink } from './bot.js';

export const topics = { nivel: '강 수위', lluvia: '비·기온·경보', ruta: '도로 통제', refugio: '대피소·침수 동네', telefono: '전화번호', noticia: '뉴스·SNS', otro: '기타' };
export const screens = {
  home: '홈', level: '수위', rain: '비', heat: '폭염과 가뭄', map: '지도', evac: '대피', news: '뉴스', board: '게시판',
  areas: '지역 목록', compare: '지역 비교', sources: '자료 출처', versions: '버전 기록',
  atlas: '강 지도', sit: '공식 현황', don: '기부할 곳'
};

function message(rows) {
  const lines = rows.slice(0, 5).map(r => `• ${BY_SLUG[r.reg]?.name || '전체 지역'} · ${topics[r.tema]} · ${screens[r.sec]} 화면`);
  if (rows.length > 5) lines.push(`외 ${rows.length - 5}건`);
  return `🔔 새 오류 제보 ${rows.length}건${rows[0].more ? ' 이상' : ''}\n\n${lines.join('\n')}\n\n내용은 관리자 페이지 「제보」 탭에서 볼 수 있습니다.`;
}

// Devuelve las consultas gastadas, incluso si falla la base.
export async function avisarAdmin(io, env, reserve = () => true) {
  if (!env.TELEGRAM_BOT_TOKEN) return 0;
  const db = env.DB, now = +io.now();
  let used = 1;
  try {
    const { results } = await db.prepare(`SELECT json_extract(v,'$.chat') chat, id, reg, tema, sec,
      EXISTS (SELECT 1 FROM errores WHERE avisado=0 AND visto=0 LIMIT 1 OFFSET 100) more
      FROM kv CROSS JOIN errores WHERE k='adminTg' AND avisado=0 AND visto=0
      AND coalesce(json_extract(v,'$.wait'),0)<=?1 AND coalesce((SELECT json_extract(v,'$.wait') FROM kv WHERE k='tg'),0)<=?1
      ORDER BY at LIMIT 100`).bind(now).all();
    if (!results.length || !reserve()) return used;
    const { chat } = results[0], hour = new Date(now + 9 * 36e5).getUTCHours();
    used++;
    const r = await send(io, env, chat, message(results), hour >= 23 || hour < 8);
    if (r.is === 'ok' || r.is === 'bad') {
      const ids = JSON.stringify(results.map(x => x.id));
      const mark = () => {
        used++;
        return db.prepare('UPDATE errores SET avisado=1 WHERE id IN (SELECT value FROM json_each(?))').bind(ids).run();
      };
      try { await mark(); } catch { await mark(); }
    } else if (r.is === 'gone') {
      used++;
      await unlink(db, chat).run();
    } else if (r.is === 'slow') {
      used++;
      // La espera queda en su propia fila: un aviso de estos nunca frena los de los vecinos.
      await db.prepare("UPDATE kv SET v=json_set(v,'$.wait',?) WHERE k='adminTg'").bind(+(io.clock || io.now)() + r.wait).run();
    }
  } catch { console.error('Telegram: no se pudo avisar al administrador'); }
  return used;
}
