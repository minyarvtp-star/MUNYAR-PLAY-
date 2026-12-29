"use strict";
const express = require("express");
const http = require("node:http");
const crypto = require("node:crypto");
const path = require("node:path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 16 * 1024,
  pingInterval: 25000,
  pingTimeout: 20000
});
const PORT = Number(process.env.PORT || 10000);
const rooms = new Map();
const MAX_LOG = 160;
const NPC_TARGET = 5;
const ROOM_TTL_MS = 30 * 60 * 1000;
const EVENT_GAP_MS = 650;

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.use(express.static(path.join(__dirname, "public"), { maxAge: "1h" }));
app.get("/api/health", (_req, res) => res.json({
  ok: true, service: "FAMILY", version: "1.2.0", rooms: rooms.size, uptime: Math.round(process.uptime())
}));

const relationPool = ["الأب","الأم","الابن","الابن الأوسط","الابنة","الأخ","الأخت","الجد","الجدة","العم","العمة","الخال","الخالة","ابن العم","بنت العم","زوجة العم","ابن الخال","بنت الخال"];
const npcNames = ["سليم","ليلى","رامي","نور","آدم","جنى","كريم","يارا","مازن","تالا","نديم","ريما","فارس","هالة","يزن","سارة"];
const secrets = [
  "رأيت ضوءاً في مكتب الأب بعد منتصف الليل.",
  "وصلتك رسالة مجهولة تطلب منك عدم الوثوق بأحد.",
  "تعرف أن مفتاح الخزانة كان مع أحد أفراد العائلة.",
  "سمعت نقاشاً حاداً قبل اختفاء الوثيقة.",
  "وجدت ورقة ممزقة تحمل توقيعاً تعرفه.",
  "أخفيت عن العائلة أنك زرت الغرفة القديمة قبل يومين.",
  "لاحظت أن أحد أفراد العائلة غيّر روايته مرتين."
];
const stories = [
  { id:"missing-document", title:"الوثيقة المفقودة", intro:"في ليلة ممطرة، اجتمعت العائلة بعد اختفاء وثيقة مهمة من مكتب الأب. الجميع يقول إنه لم يدخل المكتب، لكن شخصاً واحداً يخفي الحقيقة.", clue:"على حافة المكتب أثر حبر أزرق، والنافذة مغلقة من الداخل.", objective:"اكتشف من أخذ الوثيقة ولماذا.", beats:["كان باب المكتب موارباً رغم أن الأب يؤكد أنه أغلقه.","وجدت العائلة قصاصة ورق قرب المكتبة.","شخص ما يعرف تفاصيل لا يفترض أن يعرفها."] },
  { id:"locked-room", title:"سر الغرفة المغلقة", intro:"استيقظت العائلة لتجد الغرفة القديمة مفتوحة، رغم أن مفتاحها كان محفوظاً. في الداخل صورة ممزقة ورسالة لم يكن يفترض أن يراها أحد.", clue:"الرسالة تحمل تاريخاً يسبق اجتماع العائلة بيومين.", objective:"اعرف من فتح الغرفة وما الذي كان يبحث عنه.", beats:["الغبار على النافذة لم يتحرك، لكن الأرض تحمل آثار أقدام.","الصورة الممزقة كانت تخفي وجهاً واحداً.","أحد أفراد العائلة طلب المفتاح قبل أيام."] },
  { id:"last-dinner", title:"العشاء الأخير", intro:"خلال عشاء العائلة انطفأت الأنوار واختفى خاتم الجدة. كل فرد يروي ما كان يفعله، لكن الروايات لا تتطابق.", clue:"هناك كرسي تحرك من مكانه، وعلى الأرض زر فضي.", objective:"اربط الأدلة واكشف صاحب الرواية الكاذبة.", beats:["كان الخاتم آخر مرة قرب طبق الحلوى.","أحدهم غادر الطاولة قبل انطفاء الأنوار.","الزر الفضي لا يطابق ملابس الجميع."] },
  { id:"old-letter", title:"الرسالة القديمة", intro:"وصلت رسالة مجهولة إلى منزل العائلة، تكشف سراً قديماً يعود إلى سنوات. كل فرد يعرف جزءاً من الحكاية، لكن لا أحد يملك الحقيقة كاملة.", clue:"الرسالة مكتوبة على ورق من دفتر قديم موجود في المنزل.", objective:"اكتشف من كتب الرسالة وما السر الذي تحاول العائلة إخفاءه.", beats:["هناك صفحة ناقصة من الدفتر.","الحبر المستخدم حديث رغم قدم الورق.","أحدهم يعرف مكان الدفتر قبل أن يُسأل."] }
];
const npcLines = [
  "أنا لا أثق بالرواية التي سمعناها للتو.",
  "هناك شيء لم أخبركم به بعد.",
  "أتذكر أنني رأيت حركة قرب المكتب.",
  "علينا أن نفحص الدليل قبل اتهام أي شخص.",
  "لماذا كان المفتاح خارج مكانه المعتاد؟",
  "أشعر أن أحداً يحاول توجيه الشك بعيداً عنه.",
  "لن أتهم أحداً قبل أن أسمع رواية الجميع."
];
const judgeLines = [
  "تذكّروا أن لكل شخص معلومة لا يعرفها الآخرون.",
  "قد يكون الدليل صحيحاً، لكن تفسيره ليس بالضرورة صحيحاً.",
  "اسألوا عن التفاصيل الصغيرة؛ فيها قد تكمن الحقيقة.",
  "الحَكَم يذكّركم: التناقض أهم من كثرة الكلام."
];
const pick = list => list[crypto.randomInt(list.length)];
const cleanName = value => String(value || "").normalize("NFKC").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 22);
const cleanText = (value, max=500) => String(value || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const makeCode = () => crypto.randomBytes(4).toString("hex").slice(0,6).toUpperCase();

function addLog(room, text, kind="story") {
  room.log.push({ id: crypto.randomUUID(), text: cleanText(text, 600), kind, at: Date.now() });
  if (room.log.length > MAX_LOG) room.log.splice(0, room.log.length - MAX_LOG);
}
function chooseRelation(room) {
  const used = [...room.players.values()].map(p => p.relation);
  if (!used.length) return "الأب";
  if (used.length === 1 && used[0] === "الأب") return "الأم";
  const preferred = used.length < 3 ? ["الابن","الابنة","الابن الأوسط","الأخ","الأخت"] : relationPool;
  return pick(preferred.filter(x => !used.includes(x)).length ? preferred.filter(x => !used.includes(x)) : relationPool);
}
function addNpc(room) {
  const usedNames = new Set([...room.players.values()].map(p => p.name));
  const name = npcNames.find(x => !usedNames.has(x)) || "قريب " + (room.players.size + 1);
  const id = "npc-" + crypto.randomUUID();
  room.players.set(id, { id, name, relation:chooseRelation(room), isNPC:true, online:true, ready:true, secret:pick(secrets), secretRole:"وفيّ", lastNpcAt:0 });
}
function publicRoom(room) {
  return {
    code:room.code, name:room.name, ownerId:room.ownerId, started:room.started,
    phase:room.phase, round:room.round, scenario:room.scenario,
    players:[...room.players.values()].map(({id,name,relation,isNPC,online,ready}) => ({id,name,relation,isNPC,online,ready})),
    log:room.log.slice(-80), votes:room.votes, result:room.result, lastActivity:room.lastActivity
  };
}
function emitRoom(room) { room.lastActivity=Date.now(); io.to(room.code).emit("room:update", publicRoom(room)); }
function privateFor(room, player) {
  return { secret:player.secret, secretRole:player.secretRole || "بانتظار بدء القصة", isOwner:player.id===room.ownerId, relation:player.relation, round:room.round };
}
function createRoom(name, roomName, ownerId) {
  let roomCode; do { roomCode=makeCode(); } while (rooms.has(roomCode));
  const player={id:ownerId,name,relation:pick(relationPool),isNPC:false,online:true,ready:true,secret:pick(secrets),secretRole:"",lastActionAt:0};
  const room={code:roomCode,name:cleanName(roomName)||"عائلة "+name,ownerId,players:new Map([[ownerId,player]]),started:false,phase:"lobby",round:0,scenario:null,log:[],votes:{},result:null,lastActivity:Date.now()};
  rooms.set(roomCode,room); addLog(room,name+" أنشأ العائلة وفتح باب المنزل.","system"); return room;
}
function startGame(room) {
  if (room.started) return false;
  while (room.players.size < NPC_TARGET) addNpc(room);
  room.started=true; room.phase="investigation"; room.round=1; room.scenario=pick(stories); room.votes={}; room.result=null;
  const all=[...room.players.values()], deceiver=pick(all);
  for (const p of all) {
    p.secret=pick(secrets);
    p.secretRole=p.id===deceiver.id ? "المخادع" : (Math.random()<0.25 ? "حامل سر" : "وفيّ");
  }
  addLog(room,"بدأ الفصل الأول: "+room.scenario.title,"system");
  addLog(room,room.scenario.intro,"story");
  addLog(room,"الدليل الأول: "+room.scenario.clue,"judge");
  addLog(room,"الحَكَم: أمامكم وقت للتحقيق. استمعوا لبعضكم، وراقبوا التناقضات.","judge");
  return true;
}
function finishVote(room) {
  const counts={};
  for (const target of Object.values(room.votes)) counts[target]=(counts[target]||0)+1;
  const ranked=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  if (!ranked.length) return;
  const [targetId, votes]=ranked[0], target=room.players.get(targetId);
  const tie=ranked[1] && ranked[1][1]===votes;
  const deceiver=[...room.players.values()].find(p=>p.secretRole==="المخادع");
  const familyWon=!tie && target && deceiver && target.id===deceiver.id;
  room.phase="results";
  room.result={winner:familyWon?"العائلة":"المخادع",accused:target?.name||"غير معروف",tie:Boolean(tie),deceiver:deceiver?.name||"غير معروف",reason:tie?"تعادل التصويت.":familyWon?"نجحت العائلة في كشف المخادع.":"لم تنجح العائلة في كشف المخادع."};
  addLog(room, tie ? "انتهى التصويت بالتعادل. أفلت المخادع مؤقتاً." : "الحَكَم يكشف الحقيقة: "+deceiver.name+" كان المخادع. "+room.result.reason, "judge");
  addLog(room, familyWon?"انتصرت العائلة! أحسنتم قراءة الأدلة.":"انتصرت شخصية المخادع هذه المرة. يمكنكم إعادة اللعب بقصة جديدة.","system");
}
function rateAllowed(socket, event) {
  const now=Date.now(), key="rate_"+event, last=socket.data[key]||0;
  if (now-last<EVENT_GAP_MS) return false;
  socket.data[key]=now; return true;
}
function sendPrivate(room) {
  for (const [id,p] of room.players) if (!p.isNPC) io.to(id).emit("player:private", privateFor(room,p));
}
function npcReply(room) {
  if (!room.started || room.phase!=="investigation") return;
  const bots=[...room.players.values()].filter(p=>p.isNPC);
  if (!bots.length) return;
  const bot=pick(bots);
  addLog(room,bot.name+" ("+bot.relation+"): "+pick(npcLines),"chat");
  if (Math.random()<0.55) addLog(room,"الحَكَم: "+pick(judgeLines),"judge");
  emitRoom(room);
}
function requirePlayer(socket) {
  const room=rooms.get(socket.data.room);
  return room ? {room,player:room.players.get(socket.id)} : {};
}
function leaveCurrentRoom(socket) {
  const oldCode=socket.data.room;
  if (!oldCode) return;
  const oldRoom=rooms.get(oldCode);
  socket.leave(oldCode);
  if (!oldRoom) { delete socket.data.room; return; }
  const oldPlayer=oldRoom.players.get(socket.id);
  if (oldPlayer) oldPlayer.online=false;
  if (oldRoom.ownerId===socket.id) {
    const next=[...oldRoom.players.values()].find(p=>!p.isNPC && p.online && p.id!==socket.id);
    if (next) { oldRoom.ownerId=next.id; io.to(next.id).emit("player:private",privateFor(oldRoom,next)); }
  }
  emitRoom(oldRoom);
  setTimeout(() => {
    const current=rooms.get(oldCode);
    if (!current || current.players.get(socket.id)?.online!==false) return;
    current.players.delete(socket.id);
    if (!current.players.size) rooms.delete(oldCode); else emitRoom(current);
  },120000);
  delete socket.data.room;
}

io.on("connection", socket => {
  socket.on("room:create", (payload={}, cb=()=>{}) => {
    if (!rateAllowed(socket,"create")) return cb({ok:false,error:"انتظر لحظة ثم حاول مجدداً."});
    const name=cleanName(payload.name);
    if (!name) return cb({ok:false,error:"اكتب اسمك أولاً."});
    leaveCurrentRoom(socket);
    const room=createRoom(name,payload.roomName,socket.id);
    socket.join(room.code); socket.data.room=room.code;
    cb({ok:true,room:publicRoom(room),private:privateFor(room,room.players.get(socket.id))}); emitRoom(room);
  });
  socket.on("room:join", (payload={}, cb=()=>{}) => {
    if (!rateAllowed(socket,"join")) return cb({ok:false,error:"انتظر لحظة ثم حاول مجدداً."});
    const name=cleanName(payload.name), code=String(payload.code||"").trim().toUpperCase();
    const room=rooms.get(code);
    if (!name) return cb({ok:false,error:"اكتب اسمك أولاً."});
    if (!/^[A-F0-9]{6}$/.test(code) || !room) return cb({ok:false,error:"رمز الغرفة غير صحيح أو انتهت صلاحيتها."});
    if (room.started) return cb({ok:false,error:"بدأت القصة بالفعل. انتظر الجولة التالية."});
    if ([...room.players.values()].some(p=>!p.isNPC && p.name.toLocaleLowerCase()===name.toLocaleLowerCase())) return cb({ok:false,error:"هذا الاسم مستخدم في الغرفة."});
    leaveCurrentRoom(socket);
    const player={id:socket.id,name,relation:chooseRelation(room),isNPC:false,online:true,ready:true,secret:pick(secrets),secretRole:"",lastActionAt:0};
    room.players.set(socket.id,player); socket.join(code); socket.data.room=code;
    addLog(room,name+" انضم إلى العائلة.","system");
    cb({ok:true,room:publicRoom(room),private:privateFor(room,player)}); emitRoom(room);
  });
  socket.on("game:start", cb => {
    const {room}=requirePlayer(socket);
    if (!room) return cb?.({ok:false,error:"الغرفة غير موجودة."});
    if (!rateAllowed(socket,"start")) return cb?.({ok:false,error:"انتظر لحظة ثم حاول مجدداً."});
    if (room.ownerId!==socket.id) return cb?.({ok:false,error:"صاحب الغرفة فقط يستطيع بدء القصة."});
    if (!startGame(room)) return cb?.({ok:false,error:"القصة بدأت بالفعل."});
    sendPrivate(room); emitRoom(room); cb?.({ok:true});
  });
  socket.on("chat:send", (payload={},cb=()=>{}) => {
    const {room,player}=requirePlayer(socket), text=cleanText(payload.text,500);
    if (!rateAllowed(socket,"chat")) return cb({ok:false,error:"تمهل قليلاً قبل إرسال رسالة أخرى."});
    if (!room || !player || !text) return cb({ok:false,error:"تعذر إرسال الرسالة."});
    if (room.phase==="results") return cb({ok:false,error:"انتهت الجولة. ابدأوا قصة جديدة."});
    addLog(room,player.name+": "+text,"chat"); emitRoom(room);
    if (room.started && room.phase==="investigation") setTimeout(()=>npcReply(room),900+crypto.randomInt(900));
    cb({ok:true});
  });
  socket.on("game:action", (payload={},cb=()=>{}) => {
    const {room,player}=requirePlayer(socket), action=cleanText(payload.action,180);
    if (!rateAllowed(socket,"action")) return cb({ok:false,error:"تمهل قليلاً قبل تنفيذ خطوة أخرى."});
    if (!room || !player || room.phase!=="investigation" || !action) return cb({ok:false,error:"لا يمكن تنفيذ الإجراء الآن."});
    addLog(room,player.name+" أعلن: "+action,"action");
    const actions=room.log.filter(x=>x.kind==="action").length;
    if (actions%2===0) {
      const beat=room.scenario.beats[(room.round-1)%room.scenario.beats.length];
      addLog(room,"دليل جديد: "+beat,"judge");
    }
    emitRoom(room); cb({ok:true});
    if (Math.random()<0.45) setTimeout(()=>npcReply(room),1100);
  });
  socket.on("game:vote", (payload={},cb=()=>{}) => {
    const {room,player}=requirePlayer(socket), target=room?.players.get(String(payload.targetId||""));
    if (!rateAllowed(socket,"vote")) return cb({ok:false,error:"انتظر قليلاً قبل التصويت مجدداً."});
    if (!room || !player || room.phase!=="investigation" || !target || target.id===socket.id) return cb({ok:false,error:"اختيار غير صالح."});
    room.votes[socket.id]=target.id;
    addLog(room,player.name+" وجّه اتهاماً إلى "+target.name+".","vote");
    const humans=[...room.players.values()].filter(p=>!p.isNPC && p.online);
    if (humans.every(p=>room.votes[p.id])) finishVote(room);
    emitRoom(room); cb({ok:true});
  });
  socket.on("game:restart", cb => {
    const {room}=requirePlayer(socket);
    if (!room || room.ownerId!==socket.id) return cb?.({ok:false,error:"صاحب الغرفة فقط يستطيع بدء قصة جديدة."});
    for (const [id,p] of room.players) {
      if (p.isNPC) room.players.delete(id);
      else { p.secretRole=""; p.secret=pick(secrets); p.ready=true; }
    }
    room.started=false; room.phase="lobby"; room.round=0; room.scenario=null; room.votes={}; room.result=null;
    addLog(room,"عادت العائلة إلى الردهة. قصة جديدة بانتظاركم.","system");
    emitRoom(room); cb?.({ok:true});
  });
  socket.on("disconnect", () => {
    const room=rooms.get(socket.data.room);
    if (!room) return;
    const player=room.players.get(socket.id);
    if (player) { player.online=false; addLog(room,player.name+" فقد الاتصال مؤقتاً.","system"); }
    if (room.ownerId===socket.id) {
      const next=[...room.players.values()].find(p=>!p.isNPC && p.online);
      if (next) { room.ownerId=next.id; io.to(next.id).emit("player:private",privateFor(room,next)); }
    }
    emitRoom(room);
    setTimeout(() => {
      const current=rooms.get(room.code);
      if (!current || current.players.get(socket.id)?.online!==false) return;
      current.players.delete(socket.id);
      if (!current.players.size) rooms.delete(current.code); else emitRoom(current);
    },120000);
  });
});

const cleanup=setInterval(() => {
  const now=Date.now();
  for (const [code,room] of rooms) if (now-room.lastActivity>ROOM_TTL_MS && ![...room.players.values()].some(p=>p.online && !p.isNPC)) rooms.delete(code);
},60000);
cleanup.unref?.();
server.listen(PORT,()=>console.log("FAMILY v1.2 listening on "+PORT));
