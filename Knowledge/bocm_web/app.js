(function(){
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const D=(k,t)=>`<dfn data-k="${k}">${t||GLOSS[k].t}</dfn>`;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const dayN=s=>{const [y,m,d]=s.split('-').map(Number);return Math.round(Date.UTC(y,m-1,d)/864e5)};
const dayS=n=>new Date(n*864e5).toISOString().slice(0,10);
const sp=p=>p.map(([t,r])=>`<span class="role-${r=='o'?'other':r}">${esc(t)}</span>`).join('');

/* ---------- tooltips (ricos, se pueden fijar con clic) ---------- */
const tip=$('#tip');let pinned=null;
function showTip(el){const g=GLOSS[el.dataset.k];if(!g)return;
  tip.innerHTML=`<b>${g.t}</b><br>${g.s}${g.e?`<i>📌 Ejemplo: ${esc(g.e)}</i>`:''}${g.p?`<i><u>Por qué importa:</u> ${esc(g.p)}</i>`:''}`;tip.style.display='block';
  const r=el.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(r.left,innerWidth-400))+'px';
  const below=r.bottom+8+tip.offsetHeight<innerHeight;tip.style.top=(below?r.bottom+8:Math.max(8,r.top-8-tip.offsetHeight))+'px';}
document.addEventListener('mouseover',e=>{const d=e.target.closest('dfn[data-k]');if(d&&!pinned)showTip(d)});
document.addEventListener('mouseout',e=>{if(e.target.closest('dfn[data-k]')&&!pinned)tip.style.display='none'});
document.addEventListener('click',e=>{const d=e.target.closest('dfn[data-k]');
  if(d){pinned=d;showTip(d)}else if(!e.target.closest('#tip')){pinned=null;tip.style.display='none'}});

/* ---------- navegación y progreso ---------- */
function buildNav(){
  const nav=$('#nav');nav.innerHTML='';
  $$('main section').forEach(s=>{const a=document.createElement('a');a.href='#'+s.id;a.dataset.s=s.id;
    a.innerHTML=`<span>${s.dataset.title}</span><span class="t">${s.dataset.t>0?s.dataset.t+'′':''}</span>`;nav.appendChild(a)});
  const seen=new Set(JSON.parse(localStorage.getItem('bocm_seen2')||'[]'));
  const upd=()=>{$$('#nav a').forEach(a=>a.classList.toggle('done',seen.has(a.dataset.s)));
    const secs=$$('main section').filter(s=>s.dataset.t>0);
    $('#bar i').style.width=100*secs.filter(s=>seen.has(s.id)).length/secs.length+'%'};
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){
      $$('#nav a').forEach(a=>a.classList.toggle('on',a.dataset.s===e.target.id));
      if(e.intersectionRatio>0.2||e.boundingClientRect.height>innerHeight){seen.add(e.target.id);localStorage.setItem('bocm_seen2',JSON.stringify([...seen]));upd()}}}),
    {threshold:[0.2,0.5],rootMargin:'-10% 0px -40% 0px'});
  $$('main section').forEach(s=>io.observe(s));upd();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)document.getElementById(b.dataset.go).scrollIntoView()});

/* ---------- s0 ---------- */
$('#pic').innerHTML=`<div class="row" style="align-items:center;text-align:center">
 <div><div class="card"><b>Día 1</b><br>${D('ley','Ley 1/1999')}<br><span class="en">se publica el texto completo</span></div></div>
 <div style="flex:0 0 30px;font-size:26px">+</div>
 <div><div class="card"><b>Más adelante</b><br>Acto: «el artículo 8 recibe 2 letras nuevas»<br><span class="en">solo se publica el cambio</span></div></div>
 <div style="flex:0 0 30px;font-size:26px">+</div>
 <div><div class="card"><b>Todavía más tarde</b><br>Acto: «el artículo 9 queda así…»<br><span class="en">solo se publica el cambio</span></div></div>
 <div style="flex:0 0 30px;font-size:26px">=</div>
 <div><div class="card" style="border:2px solid var(--acc)"><b>${D('consolidar','Texto consolidado')}</b><br>la ley tal como está hoy<br><span class="en"><b>nadie lo publica: lo construyes tú</b></span></div></div></div>`;
const CH=[['bocm','1 · BOCM'],['disposicion','2 · Publicación'],['norma','3 · Norma'],['articulo','4 · Artículo'],['modificar','5 · Modificación'],['version','6 · Versión'],['vigor','7 · Entrada en vigor']];
$('#chain').innerHTML=CH.map(([k,l])=>`<button data-k="${k}">${l}</button>`).join('');
$('#chain').onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#chain button').forEach(x=>x.classList.toggle('on',x===b));const g=GLOSS[b.dataset.k];
 $('#chaininfo').innerHTML=`<b>${g.t}</b><p>${g.s}</p><p class="en">📌 <b>Ejemplo:</b> ${esc(g.e)}</p><p class="en"><b>Por qué importa:</b> ${esc(g.p)}</p>`};

/* ---------- s1 ---------- */
const dn=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
$('#days').innerHTML=dn.map((d,i)=>`<button data-d="${i}">${d}</button>`).join('');
$('#days').onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#days button').forEach(x=>x.classList.toggle('on',x===b));
 $('#dayinfo').innerHTML=b.dataset.d==6?'<b>No hay boletín los domingos</b> (ni algún festivo). Que no aparezca boletín un domingo es normal, no un error. Tu sistema solo debería alertar si falta un boletín un día en que sí debía haberlo.':'<b>Sale un boletín</b> con unas 70 publicaciones (en 2010 eran unas 210). Casi ninguna es una norma. Por eso el sistema se ejecuta <u>una vez al día</u> y lo primero que hace es clasificar. Si un día falla la descarga, debe poder «ponerse al día» al siguiente.'};
const TREE=[
 ['I. COMUNIDAD DE MADRID','maybe','El gobierno regional. Tiene 4 partes:',[
   ['A) Disposiciones Generales','core','Leyes, decretos, órdenes y sus correcciones. <b>Aquí está lo que buscas</b>, pero solo unas 40–100 publicaciones al año. ¡Ojo!: no todo decreto de aquí es una norma; algunos son ofertas de empleo o días de luto.','Ej.: Ley 8/2026 (modifica la ley de turismo).'],
   ['B) Autoridades y Personal','ignore','Nombramientos, ceses, oposiciones.','Ej.: «Se nombra director general de…». Afecta a personas, no a reglas.'],
   ['C) Otras Disposiciones','maybe','Resoluciones, convenios, subvenciones. Casi nunca son normas generales; hay que mirar el contenido.','Ej.: un convenio entre dos administraciones.'],
   ['D) Anuncios','ignore','Avisos oficiales y licitaciones.','Ej.: «Anuncio de licitación del contrato de limpieza».']]],
 ['II. DISPOSICIONES Y ANUNCIOS DEL ESTADO','ignore','Avisos de organismos del Estado central. No son normas de Madrid.',[]],
 ['III. ADMINISTRACIÓN LOCAL','maybe','Los ayuntamientos. <b>Aquí viven las ordenanzas</b>, pero muchas veces solo se publica un <i>aviso</i> sin el texto.',[
   ['Organización y funcionamiento','maybe','Aquí está la ordenanza de Loeches (verificado). Fíjate: la publicación nº 78 del día, solo un aviso de «información pública 30 días».','Sin texto íntegro no hay nada que consolidar todavía.'],
   ['Régimen económico, Urbanismo','maybe','Probablemente ordenanzas fiscales y planes urbanísticos (inferencia, por verificar).',''],
   ['Contratación, Licencias, Personal, Empleo, Otros anuncios','ignore','Contratos, licencias, personal, ofertas de empleo.','']]],
 ['IV. ADMINISTRACIÓN DE JUSTICIA','ignore','Avisos de juzgados. En 2010 eran ~37.600 al año; hoy ~460.',[]],
 ['V. OTROS ANUNCIOS','ignore','Anuncios privados: empresas, cooperativas...',[]]];
const LB={core:'núcleo',maybe:'revisar',ignore:'ignorar'};
$('#tree').innerHTML=TREE.map(([t,c,d,kids])=>`<div class="node"><div class="h"><b>${t}</b><span class="pill ${c}">${LB[c]}</span></div>
 <div class="sub"><p class="en">${d}</p>${kids.map(([a,b,e,x])=>`<div style="margin:8px 0"><span class="pill ${b}">${LB[b]}</span> <b>${a}</b><div class="en">${e}</div>${x?`<div class="en">📌 ${x}</div>`:''}</div>`).join('')}</div></div>`).join('');
$('#tree').onclick=e=>{const h=e.target.closest('.h');if(h)h.parentElement.classList.toggle('open')};
$('#idex').innerHTML=['BOCM-20261110-1','BOCM-20250526-1','BOCM-20251204-78'].map(i=>`<button data-i="${i}">${i}</button>`).join('');
$('#idex').onclick=e=>{const b=e.target.closest('button');if(b){$('#idin').value=b.dataset.i;decodeId();urls()}};
function decodeId(){const v=$('#idin').value.trim(),m=v.match(/^BOCM-(\d{4})(\d{2})(\d{2})-(\d+)$/i);
 $('#iddec').innerHTML=m?`<span class="big" style="background:#e9d6ff">BOCM</span> – <span class="big" style="background:#cfe4ff">${m[1]}${m[2]}${m[3]}</span> – <span class="big" style="background:#d3f0d9">${m[4]}</span>
  <ul class="en"><li><span class="big" style="background:#e9d6ff">BOCM</span> = el periódico.</li><li><span class="big" style="background:#cfe4ff">${m[1]}${m[2]}${m[3]}</span> = año ${m[1]}, mes ${m[2]}, día ${m[3]}: fecha de <b>publicación</b>.</li><li><span class="big" style="background:#d3f0d9">${m[4]}</span> = posición de la publicación dentro de ese boletín (el ${D('cve','número de inserción')}).</li></ul>
  <div class="en">Identifica la <i>publicación</i>, no la norma. La norma tiene su propio nombre (p. ej. Ley 8/2026) y su ${D('eli','ELI')}.</div>`:'<span class="en">Formato: BOCM-AAAAMMDD-N</span>'}
$('#idin').oninput=()=>{decodeId();urls()};decodeId();

/* ---------- s2 ---------- */
const RANKS=[
 ['Normas del Estado, UE, Tribunal Constitucional','Estado / UE','No se publican en el BOCM, pero <b>pueden cambiar normas de Madrid</b>. Es un límite de la regla «solo el BOCM»: algunos cambios no podrás verlos.','—','ignore'],
 ['Ley','Ley','La aprueba la '+D('asamblea')+'. Se nombra «Ley 8/2026, de 4 de noviembre». Puede cambiar cualquier norma de rango inferior y otras leyes.','Ley 9/2026 (Abogacía General) es una ley nueva. Ley 8/2026 modifica la ley de turismo de 1999. Etiqueta ELI: l.','core'],
 ['Decreto / Decreto Legislativo','Decreto','Lo aprueba el '+D('consejogob')+'. Desarrolla las leyes. Un '+D('decretoleg')+' tiene fuerza de ley y sirve para reunir leyes en un texto.','Decreto 66/2022 (modifica el Decreto 88/2021). ELI: d / dlg.','core'],
 ['Orden','Orden','La firma un solo consejero de una '+D('consejeria')+'. Se usa para detalles técnicos de su área.','Orden de 28 de julio de 2026 sobre modificaciones presupuestarias. ELI: o.','core'],
 ['Ordenanza (local)','Ordenanza','La aprueba un ayuntamiento. Solo vale en su municipio. En el BOCM va a la sección III, sin ELI y sin campo «rango» (en la muestra revisada).','Ordenanza de Loeches (tráfico).','maybe']];
$('#pyr').innerHTML=RANKS.map((r,i)=>`<button data-i="${i}" style="width:${50+i*12}%">${r[0]}</button>`).join('');
$('#pyr').onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#pyr button').forEach(x=>x.classList.toggle('on',x===b));const r=RANKS[b.dataset.i];
 $('#pyrinfo').innerHTML=`<h3 style="margin:0 0 6px">${r[1]} <span class="pill ${r[4]}">${r[4]=='core'?'núcleo':r[4]=='maybe'?'revisar':'fuera del BOCM'}</span></h3><p>${r[2]}</p><p class="en">📌 <b>Ejemplo:</b> ${r[3]}</p>${b.dataset.i>=1?'<p class="en"><b>Regla:</b> una norma solo puede cambiar normas de su mismo rango o inferior. Si ves un decreto «modificando» una ley, desconfía (salvo que sea decreto legislativo).</p>':''}`};
const TT=[['Decreto','<b>Tipo de norma.</b> Un decreto lo aprueba el Consejo de Gobierno. Tiene rango intermedio.'],[' 66/2022','<b>Número/año.</b> Es el decreto nº 66 de 2022. Es su «clave»: así lo citarán las normas futuras.'],[', de 20 de julio','<b>Fecha de aprobación.</b> No es la fecha de publicación (ni la de entrada en vigor).'],[', del Consejo de Gobierno','<b>Quién lo aprueba.</b> Informativo; no sirve como clave.'],[', por el que se modifica','<b>Palabras mágicas.</b> «por el que se modifica» = este acto CAMBIA otra norma. Es una de las mejores pistas para clasificar.'],[' el Decreto 88/2021, de 30 de junio','<b>La norma objetivo.</b> La que se va a modificar. Esto es el paso 3 de tu sistema: identificar a qué norma afecta.']];
$('#ttl').innerHTML=TT.map((t,i)=>`<span data-i="${i}">${esc(t[0])}</span>`).join('');
$('#ttl').onclick=e=>{const s=e.target.closest('span');if(!s)return;$$('#ttl span').forEach(x=>x.classList.toggle('sel',x===s));$('#ttlinfo').innerHTML=TT[s.dataset.i][1]};

/* ---------- s3 ---------- */
const DOC=[
 ['LEY 5/2020, de 3 de marzo, de Parques Urbanos','',0,'<b>Título.</b> Tipo + número/año + fecha de firma + tema. El número/año es cómo otras normas la citarán.','Ley 5/2020'],
 ['PREÁMBULO — «Los parques son esenciales para…»','',0,'El '+D('preambulo')+': explica para qué sirve la ley. <b>No son reglas</b> y puede mencionar cambios sin hacerlos: no lo analices como instrucciones.','Ley 5/2020 › Preámbulo'],
 ['CAPÍTULO I. Disposiciones generales','',0,'Un '+D('titulo','encabezado')+' que agrupa artículos. Da estructura; rara vez se modifica.','Ley 5/2020 › Capítulo I'],
 ['Artículo 1. Objeto. Esta ley regula el uso de los parques.','',0,'Un '+D('articulo')+': número + título ('+D('rubrica')+') + texto. Es la unidad que te piden controlar.','Ley 5/2020 › Art. 1'],
 ['Artículo 2. Horario.','',0,'Otro artículo, formado por apartados.','Ley 5/2020 › Art. 2'],
 ['1. Los parques abren de 8 a 20 horas.','ind1',0,'Un '+D('apartado')+': párrafo numerado dentro de un artículo.','Ley 5/2020 › Art. 2 › apartado 1'],
 ['2. Se exceptúan:','ind1',0,'Otro apartado, con una lista de letras.','Ley 5/2020 › Art. 2 › apartado 2'],
 ['a) Los parques infantiles.','ind2',0,'Una '+D('letra')+': elemento con letra. Es el nivel más fino al que suelen apuntar los cambios.','Ley 5/2020 › Art. 2 › apartado 2 › letra a)'],
 ['b) Los jardines históricos.','ind2',0,'Otra letra. Podría añadirse o suprimirse sola («se suprime la letra b»).','Ley 5/2020 › Art. 2 › apartado 2 › letra b)'],
 ['Artículo 2 bis. Bicicletas.','',0,'Un artículo añadido <i>después</i> sin renumerar: '+D('bis')+'. Muestra cómo crece una norma con el tiempo.','Ley 5/2020 › Art. 2 bis'],
 ['Disposición adicional única. Información.','',0,D('da')+': reglas extra tras los artículos.','Ley 5/2020 › Disp. adicional única'],
 ['Disposición transitoria única. Régimen anterior.','',0,D('dt')+': qué pasa con lo que ya estaba en marcha antes de la norma.','Ley 5/2020 › Disp. transitoria única'],
 ['Disposición derogatoria única. Queda derogada la Ley 2/1990.','',0,D('dd')+': qué normas anteriores desaparecen. Ojo: afecta a OTRA norma, no al texto de esta.','Ley 5/2020 › Disp. derogatoria única'],
 ['Disposición final única. Entrada en vigor. Esta ley entrará en vigor al día siguiente de su publicación.','',0,D('df')+': aquí está <b>la fecha de inicio</b>. Imprescindible para «texto vigente en una fecha».','Ley 5/2020 › Disp. final única'],
 ['ANEXO I [tabla: a menudo una imagen en el BOCM]','',0,D('anexo')+': tablas y listas. Son difíciles para el software, porque a menudo son imágenes.','Ley 5/2020 › Anexo I'],
 ['Madrid, a 3 de marzo de 2020. (03/15.264/20)','',0,'Firma y '+D('cve','código de inserción')+'. Hay que quitarlo del texto antes de procesar.','—']];
$('#doc').innerHTML=DOC.map((l,i)=>`<div class="ln ${l[1]}" data-i="${i}">${l[0]}</div>`).join('');
$('#doc').onclick=e=>{const l=e.target.closest('.ln');if(!l)return;$$('#doc .ln').forEach(x=>x.classList.toggle('sel',x===l));const r=DOC[l.dataset.i];
 $('#docinfo').innerHTML=r[3];$('#addr').textContent=r[4]};

/* ---------- s4 ---------- */
const CATS={new:'Norma nueva',amend:'Modifica una norma',repeal:'Deroga una norma',correct:'Corrección de errores',local:'Aviso local (sin texto)',ignore:'Ignorar'};
const TYPES=[
 ['Norma nueva','yes','Una ley, decreto u orden que crea reglas nuevas. Pistas: rango LEY/DECRETO/ORDEN y el título no dice «modifica».','Ley 9/2026 de la Abogacía General.'],
 ['Acto modificador','yes','Cambia una norma anterior. Pista: «por el que se modifica…». En el cuerpo: Uno., Dos., «texto nuevo».','Ley 8/2026 → cambia la Ley 1/1999.'],
 ['Acto derogatorio','yes','Hace desaparecer una norma o artículos. Pista: «por el que se deroga…» o una disposición derogatoria dentro de otro acto.','Ley 9/2026 deroga la Ley 3/1999.'],
 ['Texto refundido','yes','Junta una ley y sus cambios en un texto nuevo. Pasa a ser la nueva norma base.','Decreto Legislativo 1/2010.'],
 ['Corrección de errores','yes','Arregla un error de una publicación anterior. Pista: rango CORRECCIÓN y «Donde dice / Debe decir».','BOCM-20250526-1.'],
 ['Ordenanza (local)','maybe','Norma de un ayuntamiento. A menudo solo hay un aviso sin texto.','Aviso de Loeches.'],
 ['Nombramientos, personal, oposiciones','no','No tienen efecto sobre las normas.','«Se nombra director general…»'],
 ['Anuncios, licitaciones, juzgados, privados','no','El 99 % del boletín.','«Anuncio de licitación…», edictos.']];
$('#types').innerHTML=TYPES.map(t=>`<div class="card" style="margin:0"><b>${t[0]}</b><div style="margin:4px 0"><span class="pill ${t[1]=='yes'?'core':t[1]=='maybe'?'maybe':'ignore'}">${t[1]=='yes'?'cambia el texto consolidado':t[1]=='maybe'?'a veces':'sin efecto'}</span></div><div class="en">${t[2]}</div><div class="en">📌 ${t[3]}</div></div>`).join('');
const GAME=[
 ['Ley 9/2026, de 11 de noviembre, de la Abogacía General de la Comunidad de Madrid','new','real','Es una ley nueva. Rango LEY y el título no contiene «modifica». (Dentro trae su propia cláusula derogatoria y de entrada en vigor: las normas nuevas también derogan.)'],
 ['Ley 8/2026, de 4 de noviembre, por la que se modifica la Ley 1/1999, de Ordenación del Turismo','amend','real','«por la que se modifica»: es un acto modificador. Tiene un artículo único con 27 apartados (Uno., Dos., ...): 27 cambios sobre la ley de turismo.'],
 ['Decreto 66/2022, de 20 de julio, por el que se modifica el Decreto 88/2021…','amend','real','Modifica un decreto que a su vez modificaba otro (una cadena). Además deroga el artículo 15.2 del Decreto 24/2008: un acto puede hacer varias cosas.'],
 ['Corrección de errores del Decreto 27/2025, de 21 de mayo…','correct','real','Rango CORRECCIÓN. Arregla un error tipográfico («Decreto 21/2025» en vez de «27/2025»). No cambia la ley.'],
 ['Loeches. Organización y funcionamiento. Ordenanza [aviso de información pública 30 días]','local','real','Solo anuncia la aprobación inicial: no incluye el texto. Aún no se puede consolidar.'],
 ['Orden de 28 de julio de 2026… procedimientos de modificaciones presupuestarias','new','real','Es una orden nueva (también deroga expresamente algunas normas: las categorías pueden solaparse).'],
 ['Resolución por la que se nombra Director General de…','ignore','típica','Un nombramiento: personal, no cambia ninguna norma. (Ejemplo inventado, típico.)'],
 ['Anuncio de licitación del contrato de servicios de limpieza…','ignore','típica','Aviso de contratación. Ignorar. (Ejemplo inventado, típico.)'],
 ['Decreto xx/2024 por el que se deroga el Decreto 12/1998','repeal','típica','«por el que se deroga» quita una norma. (Ejemplo inventado; la auditoría vio que en títulos reales «se deroga» es raro: casi siempre está en el cuerpo.)'],
 ['Edicto del Juzgado de Primera Instancia nº 12…','ignore','típica','Aviso judicial. Ignorar. (Ejemplo inventado, típico.)']];
let gi=0,gs=0,gt=0;
function gameRender(){const g=GAME[gi%GAME.length];
 $('#game').innerHTML=`<div class="es" style="font-style:normal">${esc(g[0])} <span class="pill ${g[2]=='real'?'core':'ignore'}">${g[2]}</span></div>
 <div class="qa">${Object.entries(CATS).map(([k,v])=>`<button data-c="${k}">${v}</button>`).join('')}</div><div id="gfb"></div>`}
$('#game').onclick=e=>{const b=e.target.closest('button[data-c]');if(b&&!b.disabled){const g=GAME[gi%GAME.length];gt++;const okk=b.dataset.c===g[1]||(g[0].startsWith('Orden')&&b.dataset.c=='repeal');if(okk)gs++;
 $$('#game button[data-c]').forEach(x=>x.disabled=true);b.classList.add(okk?'ok':'bad');$('#sc2').textContent=gs+' / '+gt;
 $('#gfb').innerHTML=`<div class="fb ${okk?'g':'r'}" style="padding:10px"><b>${okk?'✅ Correcto.':'❌ La respuesta es: '+CATS[g[1]]+'.'}</b> ${g[3]}</div><p><button id="gn" class="pri">Siguiente →</button></p>`}
 if(e.target.id=='gn'){gi++;gameRender()}};gameRender();

/* ---------- s5 ---------- */
const OPS=[
 {n:'SUSTITUIR',ctx:[['Se modifica el ','o'],['Decreto 88/2021, de 30 de junio, del Consejo de Gobierno','norm'],[', del siguiente modo:','o']],
  s:[['Uno.  ','o'],['El artículo 7','target'],[' ','o'],['queda redactado en los siguientes términos:','action'],[' «Artículo 7 · Consejería de Sanidad · 1. Se suprime la Viceconsejería de Salud Pública… »','text']],
  src:'BOCM-20220721-2 (real)',paso:['La frase de apertura (en violeta) dice qué norma se cambia: el Decreto 88/2021.','«Uno.» es la primera instrucción; cada «Uno., Dos., …» es un cambio independiente.','«El artículo 7» (azul) es el objetivo: la pieza que cambia.','«queda redactado en los siguientes términos» (naranja) es la acción: sustituir.','Lo que va entre « » (verde) es el texto nuevo: reemplaza al artículo 7 entero.'],tw:'Es el caso fácil: copias el texto. La dificultad aparece si el «artículo 7» lo creó o renumeró otro acto anterior.'},
 {n:'AÑADIR',ctx:[['La ','o'],['Ley 1/1999, de 12 de marzo, de Ordenación del Turismo','norm'],[' queda modificada como sigue:','o']],
  s:[['Uno.  ','o'],['Se añaden','action'],[' ','o'],['las letras i) y j) al artículo 8','target'],[', con la siguiente redacción: ','o'],['«i) A acceder a los establecimientos turísticos abiertos al público… j) Recibir… información transparente…»','text']],
  src:'BOCM-20261110-1 (real, Ley 8/2026)',paso:['«La Ley 1/1999… queda modificada como sigue» = norma objetivo.','«Se añaden» = acción: añadir (no sustituir).','«las letras i) y j) al artículo 8» = objetivo: dos letras nuevas dentro del artículo 8.','Lo que va entre « » son las letras nuevas, i) y j).','El resto del artículo 8 queda igual: solo se suma al final de su lista.'],tw:'Necesitas el artículo 8 vigente para saber dónde colocar «i)» (tras la h). Si el artículo 8 no se conoce, no se puede aplicar.'},
 {n:'SUPRIMIR',ctx:[['En la ','o'],['Ley 5/2020','norm'],[':','o']],
  s:[['Dos.  ','o'],['Se suprime','action'],[' ','o'],['la letra b) del apartado 2 del artículo 2','target'],['.','o']],src:'ejemplo inventado, forma típica',
  paso:['«Se suprime» = acción: borrar.','El objetivo se lee de lo pequeño a lo grande: letra b) › apartado 2 › artículo 2.','No hay « »: no se pone nada en su lugar.'],tw:'Puede dejar un hueco en las letras (a, c…) o provocar que se renumere.'},
 {n:'DEROGAR',ctx:[['DISPOSICIÓN DEROGATORIA ÚNICA','o']],
  s:[['','o'],['Queda derogado','action'],[' ','o'],['el artículo 15.2','target'],[' ','o'],['del Decreto 24/2008, de 3 de abril, del Consejo de Gobierno','norm'],[', así como cuantas otras disposiciones de igual o inferior rango se opongan a lo dispuesto en el presente decreto.','o']],
  src:'BOCM-20220721-2 (real)',paso:['«Queda derogado» = acción: el artículo deja de existir a partir de la entrada en vigor.','«el artículo 15.2» = el objetivo.','«del Decreto 24/2008» = la norma (¡distinta del decreto que contiene la frase!).','La última parte («cuantas otras disposiciones se opongan») es una derogación genérica: no nombra qué se deroga.'],tw:'La derogación genérica no se puede automatizar: no se sabe qué artículos contradicen a la norma. Se marca para revisión y se documenta como limitación.'},
 {n:'RENUMERAR',ctx:[['En la ','o'],['Ley 5/2020','norm'],[':','o']],
  s:[['Tres.  ','o'],['El actual apartado 3 del artículo 12','target'],[' ','o'],['pasa a numerarse como apartado 4','action'],['.','o']],src:'ejemplo inventado, forma típica',
  paso:['«El actual apartado 3» = el objetivo, con su número viejo.','«pasa a numerarse como apartado 4» = acción: cambiar el número.','No hay « »: el texto no cambia, solo su «dirección».'],tw:'Efecto cascada: otros apartados se desplazan y referencias como «véase el apartado 3» pueden quedar apuntando a otra cosa. Conviene un identificador interno estable.'},
 {n:'CAMBIAR PALABRAS',ctx:[['En la ','o'],['Ley 5/2020','norm'],[':','o']],
  s:[['Cuatro.  ','o'],['En el artículo 7.2,','target'],[' ','o'],['donde dice «veinte días» debe decir','action'],[' ','o'],['«treinta días»','text'],['.','o']],src:'ejemplo inventado, forma típica',
  paso:['«En el artículo 7.2» = objetivo: artículo 7, apartado 2.','«donde dice … debe decir» = acción: sustituir solo unas palabras.','«treinta días» = el texto nuevo.'],tw:'¿Y si «veinte días» aparece dos veces en el apartado? Necesitas el texto vigente exacto para saber cuál.'}];
function opRender(i){const o=OPS[i];$$('#opbar button').forEach((b,j)=>b.classList.toggle('on',i==j));
 $('#opview').innerHTML=`<div class="legend" style="margin:8px 0"><span class="role-norm">① norma</span><span class="role-target">② objetivo</span><span class="role-action">③ acción</span><span class="role-text">④ texto nuevo</span></div>
 <div class="en">Primero el acto dice qué norma cambia:</div><div class="es sent">${sp(o.ctx)}</div>
 <div class="en">Luego cada cambio numerado es una instrucción:</div><div class="es sent">${sp(o.s)}</div>
 <p><b>Paso a paso:</b></p><ol class="steps">${o.paso.map(p=>`<li>${p}</li>`).join('')}</ol>
 <p class="warn"><b>Dificultad:</b> ${o.tw}</p><div class="en">Fuente: ${o.src}</div>`}
$('#opbar').innerHTML=OPS.map((o,i)=>`<button data-i="${i}">${o.n}</button>`).join('');
$('#opbar').onclick=e=>{const b=e.target.closest('button');if(b)opRender(+b.dataset.i)};opRender(0);
const BASE=['1. Los parques abren de 8 a 20 horas.','2. Se prohíbe el acceso con bicicletas.','3. Los perros irán con correa.'];
const BA=[
 {n:'SUSTITUIR',ins:'El apartado 1 del artículo 4 queda redactado así: «1. Los parques abren de 8 a 22 horas.»',af:[['1. Los parques abren de 8 a 22 horas.','chg'],[BASE[1],''],[BASE[2],'']],note:'El apartado 1 se tira y se pone el texto nuevo. Los demás no se tocan.'},
 {n:'AÑADIR',ins:'Se añade un apartado 4 al artículo 4: «4. Se prohíbe fumar.»',af:[[BASE[0],''],[BASE[1],''],[BASE[2],''],['4. Se prohíbe fumar.','add']],note:'Se suma una pieza nueva al final. No se pierde nada.'},
 {n:'SUPRIMIR',ins:'Se suprime el apartado 2 del artículo 4.',af:[[BASE[0],''],['2. Se prohíbe el acceso con bicicletas. (suprimido)','del'],[BASE[2],'']],note:'Hasta la fecha de entrada en vigor, el apartado 2 estaba vigente; desde ella, ya no. El historial se conserva.'},
 {n:'DEROGAR',ins:'Queda derogado el artículo 4.',af:[['Artículo 4. [derogado]','del']],note:'El artículo completo desaparece desde la fecha de entrada en vigor; antes, sigue con su texto.'},
 {n:'RENUMERAR',ins:'Se inserta un nuevo apartado 2: «2. Se prohíbe fumar.» Los actuales apartados 2 y 3 pasan a ser los apartados 3 y 4.',af:[[BASE[0],''],['2. Se prohíbe fumar.','add'],['3. Se prohíbe el acceso con bicicletas. (antes era el 2)','chg'],['4. Los perros irán con correa. (antes era el 3)','chg']],note:'El texto de las dos últimas no cambia, pero sí su número. Si algo decía «véase el apartado 3», ahora apunta a otra cosa.'},
 {n:'CAMBIAR PALABRAS',ins:'En el apartado 1 del artículo 4, donde dice «20 horas» debe decir «21 horas».',af:[['1. Los parques abren de 8 a 21 horas.','chg'],[BASE[1],''],[BASE[2],'']],note:'Solo cambian unas palabras. Para hacerlo bien necesitas el texto vigente exacto.'}];
function baRender(i){$$('#bbar button').forEach((b,j)=>b.classList.toggle('on',i==j));const o=BA[i];
 $('#bview').innerHTML=`<div class="ba"><div><h5>Antes: Artículo 4. Normas de uso</h5>${BASE.map(l=>`<div>${l}</div>`).join('')}</div><div><h5>Instrucción</h5><div class="es" style="margin:0">${esc(o.ins)}</div></div><div><h5>Después</h5>${o.af.map(l=>`<div class="${l[1]}">${l[0]}</div>`).join('')}</div></div><p class="en">🔎 ${o.note}</p>`}
$('#ba').innerHTML='<div class="qa" id="bbar">'+BA.map((o,i)=>`<button data-i="${i}">${o.n}</button>`).join('')+'</div><div id="bview"></div>';
$('#bbar').onclick=e=>{const b=e.target.closest('button');if(b)baRender(+b.dataset.i)};baRender(0);
const DR=[['Se añade un nuevo artículo 12 bis, con la siguiente redacción: «…»','AÑADIR','«Se añade» + «nuevo artículo» = añadir. El «bis» es el truco para insertarlo entre el 12 y el 13.'],['Se da nueva redacción al apartado 2 del artículo 5: «…»','SUSTITUIR','«Se da nueva redacción» = sustituir el texto anterior por el que va entre « ».'],['Quedan suprimidos los artículos 15 a 18.','SUPRIMIR','«Quedan suprimidos» = borrar. Aquí el objetivo es un rango (del 15 al 18) y no lleva texto nuevo.'],['Se deroga la Ley 3/1995, de 2 de mayo.','DEROGAR','«Se deroga» + una ley completa = derogación de una norma entera desde la fecha de entrada en vigor.'],['Los actuales apartados 4 y 5 pasan a ser los apartados 5 y 6.','RENUMERAR','«pasan a ser» cambia los números; no hay texto nuevo. Ojo con las referencias internas.'],['Se sustituye la expresión «Consejería de Sanidad» por «Consejería de Salud».','CAMBIAR PALABRAS','Solo cambian unas palabras; se aplica a toda la norma o a la pieza indicada, según el texto.']];
$('#drill').innerHTML=DR.map((d,i)=>`<div style="margin:12px 0"><div class="es">${esc(d[0])}</div><div class="qa" data-i="${i}">${OPS.map(o=>`<button data-a="${o.n}">${o.n}</button>`).join('')}</div><div class="en dfb"></div></div>`).join('');
$('#drill').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const q=b.parentElement,i=+q.dataset.i,ok=b.dataset.a===DR[i][1];
 b.classList.add(ok?'ok':'bad');q.nextElementSibling.innerHTML=(ok?'✅ ':'❌ Prueba otra. ')+(ok?DR[i][2]:'');if(ok)$$('button',q).forEach(x=>x.disabled=true)};
$('#opcards').innerHTML=[['Un acto, muchos cambios','La Ley 8/2026 tiene un artículo único con 27 apartados: 27 cambios. Cada «Uno.», «Dos.» es independiente.'],['Lo que va entre « » puede ser un artículo entero','O una sola letra. Pueden aparecer comillas dentro de comillas; hay que contarlas con cuidado.'],['Varios objetivos en una frase','«Los apartados 1 y 2 del artículo 1 quedan redactados…» son dos objetivos en una sola instrucción.'],['En una ley ómnibus, cada artículo cambia una norma distinta','Ley 11/2022: unas 170 frases «queda redactado» repartidas entre muchas leyes. Cada una hay que atribuirla a su norma.']].map(c=>`<div class="card" style="margin:0"><b>${c[0]}</b><div class="en">${c[1]}</div></div>`).join('');

/* ---------- s6 simulador ---------- */
const B0=dayN('2020-01-01'),N=731;
const ACTS={L:{lab:'Ley 5/2020',pub:'2020-03-01',eff:'2020-03-02',s:'Ley original (texto completo). Se publica el 1-3-2020 y entra en vigor el día siguiente.'},
 A:{lab:'Acto A',pub:'2020-09-15',eff:'2020-09-15',s:'El artículo 2 queda redactado así: «1. Los parques abren de 8 a 22 horas. 2. Los perros irán con correa.»  — en vigor el día de su publicación.'},
 B:{lab:'Acto B',pub:'2021-02-10',eff:'2021-05-10',s:'Se añade un nuevo artículo 2 bis: «Se permiten las bicicletas en las vías principales.»  — entra en vigor a los tres meses de su publicación.'},
 C:{lab:'Acto C',pub:'2021-06-01',eff:'2021-06-02',s:'Se suprime el apartado 2 del artículo 2. Se deroga el artículo 3.  — en vigor al día siguiente.'},
 D:{lab:'Corrección D',pub:'2021-07-05',eff:'(retroactiva)',s:'Corrección de errores del Acto A: Donde dice «22 horas», debe decir «21 horas».'}};
Object.values(ACTS).forEach(a=>{a.p=dayN(a.pub)-B0;a.e=a.eff[0]=='('?a.p:dayN(a.eff)-B0});
const hr=k=>k>=ACTS.D.p?'21:00':'22:00';
const ARTS=[
 {t:'Art. 1 · Objeto',v:[{a:'L',x:()=>'Esta ley regula el uso de los parques urbanos.'}]},
 {t:'Art. 2 · Horario',v:[{a:'L',x:()=>'1. Los parques abren de 8:00 a 20:00.\n2. Los perros irán con correa.'},
   {a:'A',x:k=>`1. Los parques abren de 8:00 a ${hr(k)}.\n2. Los perros irán con correa.`,corr:1},
   {a:'C',x:k=>`1. Los parques abren de 8:00 a ${hr(k)}.\n2. [apartado suprimido]`,corr:1}]},
 {t:'Art. 2 bis · Bicicletas',v:[{a:'B',x:()=>'Se permiten las bicicletas en las vías principales.'}]},
 {t:'Art. 3 · Multas',v:[{a:'L',x:()=>'Incumplir esta ley se sanciona con hasta 100 €.'},{a:'C',x:()=>null}]}];
let mode='eff';
const tOf=v=>mode=='eff'?ACTS[v.a].e:ACTS[v.a].p;
let LAST=null,NEW={};
function sim(){const d=+$('#dt').value,k=+$('#kn').value;$('#dtl').textContent=dayS(B0+d);$('#knl').textContent=dayS(B0+k);
 let h='';ARTS.forEach(ar=>{const vis=ar.v.filter(v=>ACTS[v.a].p<=k&&tOf(v)<=d);const cur=vis[vis.length-1];
  const txt=cur?cur.x(k):undefined;const cls=!cur?'':txt===null?'gone':(cur.a!=='L'?'new':'');
  const body=!cur?'<span class="en">no existe (todavía) en esta fecha</span>':txt===null?'<span class="en">derogado ✕ (hasta la derogación sí estaba vigente)</span>':`<pre>${esc(txt)}</pre>`;
  const chips=vis.map(v=>`<span class="chip">${ACTS[v.a].lab}</span>`).join('')+(cur&&cur.corr&&k>=ACTS.D.p?'<span class="chip corr">+ Corrección D</span>':'');
  const sig=cur?(txt===null?'#gone':txt):'#none';const ch=(LAST&&LAST[ar.t]!==undefined&&LAST[ar.t]!==sig)?'<span class="chg">● cambió</span>':'';NEW[ar.t]=sig;
  h+=`<div class="art ${cls}${ch?' flash':''}"><div class="arth"><b>${ar.t}</b>${ch}</div>${body}<div class="proc">${chips?'procede de: '+chips:''}</div></div>`});LAST=NEW;NEW={};
 $('#sim').innerHTML=h;
 const b=ACTS.B;let w='';
 if(d>=b.p&&d<b.e)w=mode=='pub'?'⚠ Modo ingenuo: el Art. 2 bis ya aparece, pero el Acto B <b>no entra en vigor hasta '+b.eff+'</b>. Respuesta equivocada para esta fecha.':'ℹ El Acto B ya está publicado pero <b>todavía no está en vigor</b> (espera de 3 meses). Por eso el Art. 2 bis aún no existe: correcto.';
 $('#simwarn').innerHTML=w?`<div class="warn">${w}</div>`:'';
 visAct(d);}
function tl(sel,pts,min,max,cur){const el=$(sel);el.innerHTML='<div class="ax"></div>'+pts.map(p=>`<div class="pt" style="left:${(p.d-min)/(max-min)*100}%"><span class="${p.up?'up':'dn'}">${p.l}</span></div>`).join('')+(cur!=null?`<div class="pt" style="left:${(cur-min)/(max-min)*100}%;background:#1f5fae;width:14px;height:14px;top:37px"></div>`:'')}
$('#dt').oninput=sim;$('#kn').oninput=sim;
$('#m_eff').onclick=()=>{mode='eff';$('#m_eff').classList.add('on');$('#m_pub').classList.remove('on');sim()};
$('#m_pub').onclick=()=>{mode='pub';$('#m_pub').classList.add('on');$('#m_eff').classList.remove('on');sim()};
const TOUR=[['2020-02-15','① Antes de la ley','Todavía no existe nada. El sistema debe decir «norma no vigente en esa fecha».'],
 ['2020-03-02','② Nace la ley','Se publicó el 1-3 y entra en vigor el 2-3. Hay tres artículos. Procedencia: solo «Ley 5/2020».'],
 ['2020-10-01','③ Acto A (sustituir)','El Acto A sustituyó el artículo 2: ahora abre hasta las 22 h. Procedencia del art. 2: Ley 5/2020 → Acto A. Los artículos 1 y 3 no cambian.'],
 ['2021-03-15','④ Acto B publicado, no en vigor','El Acto B salió el 10-2-2021 pero dice «a los tres meses». El art. 2 bis aún no existe. Si cuentas desde la publicación te equivocas.'],
 ['2021-05-10','⑤ Acto B en vigor','Por fin aparece el art. 2 bis (se añade).'],
 ['2021-06-02','⑥ Acto C','Suprime el apartado 2 del art. 2 y deroga el art. 3. El art. 3 sigue en el historial pero ya no está vigente.'],
 ['2021-08-01','⑦ La corrección D','La Corrección D (5-7-2021) dice «21 horas» donde el Acto A puso «22». Como es retroactiva, afecta también a las fechas anteriores (prueba a ver el 2020-10-01 ahora). Con el control avanzado verás qué se sabía antes.']];
let cur=0;
$('#stepper').innerHTML=TOUR.map(([d,l],i)=>`<li data-i="${i}"><b>${i+1}</b><span>${l.replace(/^[①②③④⑤⑥⑦] /,'')}</span></li>`).join('');
function go(i,first){cur=Math.max(0,Math.min(TOUR.length-1,i));const t=TOUR[cur];
 if(first)LAST=null;
 $('#dt').value=dayN(t[0])-B0;$('#kn').value=N;sim();
 $$('#stepper li').forEach((x,n)=>{x.classList.toggle('on',n===cur);x.classList.toggle('done',n<cur)});
 $('#tournote').innerHTML=`<div class="tt">${t[1].replace(/^[①②③④⑤⑥⑦] /,'')}</div><p>${t[2]}</p>`;
 $('#prev').disabled=cur==0;$('#next').disabled=cur==TOUR.length-1;$('#next').textContent=cur==TOUR.length-1?'Fin ✓':'Siguiente →'}
$('#stepper').onclick=e=>{const l=e.target.closest('li');if(l)go(+l.dataset.i)};
$('#prev').onclick=()=>go(cur-1);$('#next').onclick=()=>go(cur+1);
function visAct(d){$$('#acts .act').forEach(x=>{const a=ACTS[x.dataset.k];x.classList.toggle('off',a.p>d)})}
$('#acts').innerHTML=Object.entries(ACTS).map(([k,a])=>`<div class="act" data-k="${k}"><span class="chip">${a.lab}</span> <span class="en">publicado ${a.pub}${a.eff[0]=='('?'':' · en vigor '+a.eff}</span><div class="es">${esc(a.s)}</div></div>`).join('');
go(0,true);

/* ---------- s7 ---------- */
const DX=[{n:'Ley 8/2026',pts:[['2026-11-04','firmada'],['2026-11-10','publicada'],['2027-02-10','en vigor (≈)']],note:'La disposición final dice «entrará en vigor a los tres meses de su publicación». Contando de fecha a fecha, ≈ 10 de febrero de 2027 (el criterio exacto de cómputo es un detalle por confirmar). Entre el 10-11-2026 y esa fecha rige el texto antiguo de la Ley 1/1999. (BOCM-20261110-1, real)'},
 {n:'Decreto 66/2022',pts:[['2022-07-20','aprobado'],['2022-07-21','publicado = en vigor']],note:'Dice «entrará en vigor el día de su publicación»: el caso más sencillo, las tres fechas casi coinciden. (BOCM-20220721-2, real)'},
 {n:'Orden 28/07/2026',pts:[['2026-07-28','firmada'],['2026-08-05','publicada'],['2026-08-06','en vigor']],note:'Se firmó el 28 de julio, pero no se publicó hasta el 5 de agosto (8 días después) y entra en vigor «al día siguiente al de su publicación»: el 6 de agosto. (BOCM-20260805-1, real)'}];
function dxRender(i){const x=DX[i];$$('#dpick button').forEach((b,j)=>b.classList.toggle('on',i==j));const ds=x.pts.map(p=>dayN(p[0]));
 const mn=Math.min(...ds)-5,mx=Math.max(...ds)+5;tl('#dtl2',x.pts.map((p,j)=>({d:dayN(p[0]),l:p[1]+' '+p[0],up:j%2==0})),mn,mx,null);
 $('#dnote').innerHTML=`<div class="warn"><b>${x.n}:</b> ${x.note}</div><p class="en">Para «el texto vigente el día X» cuenta la fecha de <b>entrada en vigor</b>, que está en la disposición final como texto libre. La fecha de publicación sirve como <b>procedencia</b> (de qué publicación sale el texto).</p>`}
$('#dpick').innerHTML=DX.map((x,i)=>`<button data-i="${i}">${x.n}</button>`).join('');
$('#dpick').onclick=e=>{const b=e.target.closest('button');if(b)dxRender(+b.dataset.i)};dxRender(0);

/* ---------- s8 ---------- */
const XL=[['<identificador>BOCM-20250526-1</identificador>','<b>ID de la publicación.</b> Fecha + posición ese día. Es tu clave principal para guardar y citar.'],
['<departamento>CONSEJERÍA DE EDUCACIÓN, CIENCIA Y UNIVERSIDADES</departamento>','<b>Organismo emisor.</b> Los nombres cambian con cada remodelación del gobierno: no lo uses como clave.'],
['<rango>CORRECCIÓN</rango>','<b>Tipo/rango.</b> Valores vistos: LEY, DECRETO, ORDEN, CORRECCIÓN. Vacío en los avisos locales. Es el mejor primer clasificador.'],
['<fecha_publicacion>2025/05/26</fecha_publicacion>','<b>Fecha de publicación</b> en el BOCM. Tu «fecha de procedencia».'],
['<fecha_disposicion>2025/05/21</fecha_disposicion>','<b>Fecha del acto.</b> En las correcciones coincide con la fecha de la norma corregida: ¡un enlace gratis a la norma afectada!'],
['<titulo>Decreto – Corrección de errores del Decreto 27/2025…</titulo>','<b>Título.</b> Palabras como «modifica», «deroga», «Corrección de errores» clasifican la mayoría de publicaciones.'],
['<diario_numero>124</diario_numero>','<b>Número de boletín del año.</b>'],
['<seccion>I. COMUNIDAD DE MADRID</seccion>','<b>Sección.</b> Las ordenanzas están en III.'],
['<apartado>A) Disposiciones Generales</apartado>','<b>Subsección.</b> A = disposiciones generales, donde viven las normas.'],
['<url_pdf>…/BOCM-20250526-1.PDF</url_pdf>','<b>El PDF firmado:</b> único formato legalmente auténtico.'],
['<texto>1CORRECCIÓN de errores del Decreto 27/2025… Donde dice: … Debe decir: …</texto>','<b>El cuerpo.</b> Texto plano: sin etiquetas de artículo. El «1» pegado al inicio es el número de inserción: hay que quitarlo.']];
$('#xml').innerHTML='<span class="l" style="color:#8a93a1">&lt;documento&gt; (recortado; fichero real BOCM-20250526-1)</span>'+XL.map((l,i)=>`<span class="l" data-i="${i}">  ${esc(l[0])}</span>`).join('');
$('#xml').onclick=e=>{const l=e.target.closest('.l[data-i]');if(!l)return;$$('#xml .l').forEach(x=>x.classList.toggle('sel',x===l));$('#xmlinfo').innerHTML=XL[l.dataset.i][1]};
const CLS=[[/nombra|\bcese\b|oposiciones|licitaci[oó]n|edicto|juzgado/i,'Ignorar','contiene una palabra de personal, contratación o juzgado'],
 [/correcci[oó]n de errores|corrigen los errores/i,'Corrección de errores','contiene «corrección de errores»'],
 [/texto refundido/i,'Texto refundido (norma nueva)','contiene «texto refundido»'],
 [/se modifica|se modifican|modificaci[oó]n/i,'Modificación','contiene «se modifica»'],
 [/se deroga|se derogan/i,'Derogación','contiene «se deroga»'],
 [/ordenanza/i,'Ordenanza local (¿trae texto o solo aviso?)','contiene «ordenanza»'],
 [/^\s*(ley|decreto|orden)\b/i,'Norma nueva (probable)','empieza por ley/decreto/orden y no dice «modifica»']];
function cls(){const v=$('#clsin').value;const r=CLS.find(c=>c[0].test(v));
 $('#clsout').innerHTML=r?`<span class="pill core">${r[1]}</span> <span class="en">porque ${r[2]}.</span>`:'<span class="pill maybe">No lo sé → a revisión</span>';}
$('#clsex').innerHTML=[['Ley 8/2026, de 4 de noviembre, por la que se modifica la Ley 1/1999','Modificación'],['Corrección de errores del Decreto 27/2025','Corrección'],['Resolución por la que se nombra Director General de Sanidad','Personal'],['Ley 11/2022, de Medidas Urgentes para el Impulso de la Actividad Económica','Ómnibus (¡falla!)']].map(([t,l])=>`<button data-t="${esc(t)}">${l}</button>`).join('');
$('#clsex').onclick=e=>{const b=e.target.closest('button');if(b){$('#clsin').value=b.dataset.t;cls();if(b.textContent.includes('falla'))$('#clsout').insertAdjacentHTML('beforeend','<div class="warn">⚠ Falla: es una ley ómnibus que modifica muchas leyes, pero su título no dice «modifica». Las reglas simples no bastan: hay que leer el cuerpo. Por eso se combinan título + rango + cuerpo.</div>')}};
$('#clsin').oninput=cls;cls();
function urls(){const m=$('#idin').value.trim().match(/^BOCM-(\d{4})(\d{2})(\d{2})-(\d+)$/i);
 $('#urls').innerHTML=m?['html','xml','json','PDF'].map(f=>{const id=`BOCM-${m[1]}${m[2]}${m[3]}-${m[4]}`;const u=f=='html'?`https://www.bocm.es/bocm-${m[1]}${m[2]}${m[3]}-${m[4]}`:`https://www.bocm.es/boletin/CM_Orden_BOCM/${m[1]}/${m[2]}/${m[3]}/${id}.${f}`;return `<div>${f}: <a href="${u}" target="_blank" rel="noopener">${u}</a></div>`}).join(''):'<span class="en">Escribe un ID válido en la sección 1</span>'}urls();

/* ---------- s9 trampas ---------- */
const GO=[['Tablas como imágenes','Tablas y algunos anexos son GIF en el HTML/XML. Solo el PDF tiene el contenido.','En la corrección de la Ley 9/2024, el «dice / debe decir» está en una imagen.','Marcar como «no procesable» (o usar PDF/OCR con aviso). Nunca inventar el texto.'],
['Ordenanzas sin texto','Muchos avisos locales anuncian la aprobación pero no incluyen el texto. Otros tienen el cuerpo en blanco en el XML.','Loeches: solo 30 días de información pública. Navalcarnero: «cuyo contenido es el siguiente» y el XML vacío.','Registrar el hecho y esperar/recuperar el texto íntegro; declarar la limitación.'],
['Leyes ómnibus','Una ley modifica 10 o más leyes no relacionadas. Cada artículo apunta a otra norma.','Ley 11/2022: ~170 frases «queda redactado» y ~50 «se añade»; unos 525.000 caracteres.','Dividir por artículo y atribuir cada cambio a su norma.'],
['Modificar una modificación','El Acto C edita un artículo que el Acto B añadió a la Ley A.','Decreto 66/2022 modifica el 88/2021, que ya había sido modificado por el 157/2021.','Aplicar en orden cronológico; si falta un eslabón, marcar «no resuelto».'],
['bis y renumeraciones','Los números no son identidades estables: aparece «12 bis» o se desplazan los apartados.','«Se modifica el artículo 15, que pasa a ser el artículo 12» (Ley 7/2024).','Usar un ID interno estable distinto de la etiqueta visible.'],
['Entrada en vigor por fases','Partes distintas de un mismo acto empiezan en fechas distintas.','Ley 11/2022: una modificación se aplica «a partir de los tres meses» y otra «surtirá efectos desde el 1 de enero de 2020» (retroactiva).','Guardar una fecha de efecto por cada cambio, no una por acto.'],
['Correcciones escondidas','El «dice / debe decir» a veces solo está en el PDF; las correcciones pueden tener sus propias erratas.','BOCM-20250526-1 dice «Convenio» refiriéndose a un decreto.','Leer el PDF cuando el XML no basta; no fiarse ciegamente.'],
['Cambios que vienen de fuera','Leyes del Estado, normas de la UE y sentencias pueden cambiar normas de Madrid sin un acto modificador en el BOCM.','Una sentencia del Tribunal Constitucional que anula un artículo.','Es un límite de «solo el BOCM»: declararlo en las limitaciones.'],
['Derogaciones genéricas','«Cuantas disposiciones se opongan…» deroga normas sin nombrarlas.','Casi todas las normas de la muestra la traen.','No adivinar: señalar para revisión humana.'],
['Texto plano','No hay etiquetas de artículo. Hay que reconocer «Artículo N.» con espacios irregulares y erratas.','«CAPÍTULO ll» con dos eles minúsculas en lugar de «II».','Expresiones regulares tolerantes + validación.'],
['Nombres que cambian','Las consejerías se renombran con cada gobierno.','Muchos nombres obsoletos en los filtros de búsqueda.','Identificar normas por número/año, no por organismo.'],
['No todo es auténtico','Solo el PDF firmado tiene validez legal; la reutilización tiene condiciones restrictivas.','El HTML lo dice expresamente.','Citar siempre la publicación de origen y avisar del carácter informativo.']];
$('#gotchas').innerHTML=GO.map(g=>`<div class="flip"><div class="in"><div class="front"><b>${g[0]}</b><div class="en">haz clic para ver</div></div><div class="back"><p><b>Qué pasa:</b> ${g[1]}</p><p>📌 ${g[2]}</p><p><b>Qué hacer:</b> ${g[3]}</p></div></div></div>`).join('');
$('#gotchas').onclick=e=>{const f=e.target.closest('.flip');if(f)f.classList.toggle('f')};

/* ---------- s10 ---------- */
const PI=[['1 · Descargar a diario','Bajar las publicaciones de cada día con educación (10 s entre peticiones). Reejecutable: si un día falla, se pone al día.','Ej.: ayer fallé → hoy bajo ayer y hoy.',20],
['2 · Clasificar','rango + sección + palabras del título → nueva / modifica / deroga / corrección / ignorar.','Ej.: «por la que se modifica» → modificación.',30],
['3 · Encontrar la norma objetivo','El título y la frase de apertura dan «Ley 1/1999». Las ómnibus nombran varias.','Ej.: «La Ley 1/1999… queda modificada como sigue».',45],
['4 · Extraer cambios','Frase → {objetivo, acción, texto nuevo}. Reglas para lo regular; marcar lo difícil.','Ej.: «Se añaden las letras i) y j) al artículo 8…».',90],
['5 · Aplicar en orden','Reproducir cambios con fecha de entrada en vigor, renumeraciones y correcciones.','Ej.: B antes que C porque C usa lo que B creó.',85],
['6 · Guardar y consultar','Una versión por artículo con [desde, hasta) y publicaciones de origen. Consulta por fecha.','Ej.: «art. 8, 1-3-2027».',35],
['7 · Verificar','Comparar con el consolidado del BOE (solo comprobar, nunca producir).','Ej.: el BOE consolida 136 normas de Madrid.',40]];
$('#pipe').innerHTML=PI.map(p=>`<div class="card" style="margin:0"><b>${p[0]}</b><div class="en">${p[1]}</div><div class="en">📌 ${p[2]}</div><div class="meter"><i style="width:${p[3]}%"></i></div><span class="en">dificultad</span></div>`).join('');

/* ---------- glosario ---------- */
function gl(q){q=(q||'').toLowerCase();$('#gl').innerHTML=Object.values(GLOSS).filter(g=>!q||(g.t+g.s+g.e).toLowerCase().includes(q)).sort((a,b)=>a.t.localeCompare(b.t,'es')).map(g=>`<div class="gi"><b>${g.t}</b><div>${g.s}</div><div class="en">📌 ${esc(g.e)}</div><div class="en"><b>Por qué importa:</b> ${esc(g.p)}</div></div>`).join('')}
$('#gq').oninput=e=>gl(e.target.value);gl();

/* ---------- ejemplos reales + auditoría ---------- */
if(window.EXAMPLES&&EXAMPLES.length){
 const s=document.createElement('section');s.id='sej';s.dataset.t='4';s.dataset.title='Ejemplos reales';
 const types=[...new Set(EXAMPLES.map(e=>e.tipo))];
 s.innerHTML=`<span class="tag">Ejemplos reales</span><h2>Directos del BOCM</h2><p class="lead">${EXAMPLES.length} extractos reales de la auditoría, cada uno explicado paso a paso. Filtra por tipo y abre «paso a paso».</p>
 <div class="idea"><b>Qué encontró la auditoría</b> (muestra de 49 peticiones; los recuentos son aproximados)</div>
 <div class="grid">
 <div class="card" style="margin:0"><b>~20.000 publicaciones al año</b><div class="en">2026 hasta ahora. En 2010 eran ~66.000: los avisos judiciales bajaron de ~37.600 a ~460.</div></div>
 <div class="card" style="margin:0"><b>~70 por boletín</b><div class="en">En 2024. En 2010 eran ~213. Unos 311 boletines al año.</div></div>
 <div class="card" style="margin:0"><b>0,2–0,4 % son normas generales</b><div class="en">40–100 al año, casi todas en la sección I.A.</div></div>
 <div class="card" style="margin:0"><b>I.A ≠ siempre una norma</b><div class="en">Hay decretos que son ofertas de empleo, luto oficial o creación de escuelas.</div></div>
 <div class="card" style="margin:0"><b>«se deroga» NO sale en los títulos</b><div class="en">0 de 70 títulos de I.A muestreados. Las derogaciones están en el cuerpo.</div></div>
 <div class="card" style="margin:0"><b>Diciembre = leyes de presupuestos</b><div class="en">Las leyes grandes de «medidas fiscales» llegan juntas a finales de diciembre.</div></div></div>
 <p class="en">También: una modificación puede apuntar a un <i>texto refundido</i> y no a la ley original; los preámbulos mencionan verbos de cambio sin cambiar nada; una misma supresión puede decirse dos veces; una ordenanza declara una entrada en vigor <i>anterior</i> a su publicación; el aviso inicial y el definitivo de una ordenanza tienen el mismo título.</p>
 <div class="qa" id="exf"><button class="on" data-t="">Todos</button>${types.map(t=>`<button data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div><div id="exl"></div>`;
 $('#s11').before(s);
 const rend=t=>{$('#exl').innerHTML=EXAMPLES.filter(e=>!t||e.tipo==t).map(e=>`<div class="card"><span class="pill maybe">${esc(e.tipo)}</span> <a href="${esc(e.url)}" target="_blank" rel="noopener" class="mono">${esc(e.id)}</a>
   <div class="en"><b>${esc(e.titulo||'')}</b></div><div class="es">${esc(e.extracto||'')}</div><p>${esc(e.explicacion||'')}</p>
   <details class="gx"><summary>Paso a paso</summary><ol class="steps">${(e.paso_a_paso||[]).map(p=>`<li>${esc(p)}</li>`).join('')}</ol>${e.que_haria_el_sistema?`<p class="warn"><b>Qué haría el sistema:</b> ${esc(e.que_haria_el_sistema)}</p>`:''}${e.marcadores?`<div class="en"><b>Cómo reconocerlo:</b> ${esc([].concat(e.marcadores).join(' · '))}</div>`:''}</details></div>`).join('')};
 rend('');$('#exf').onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#exf button').forEach(x=>x.classList.toggle('on',x===b));rend(b.dataset.t)};
}

/* ---------- puntos de control ---------- */
const RES=JSON.parse(localStorage.getItem('bocm_res2')||'{}');
function saveRes(){localStorage.setItem('bocm_res2',JSON.stringify(RES))}
function totals(){let ok=0,n=0;Object.keys(CHECKS).forEach(s=>CHECKS[s].forEach((q,i)=>{n++;if(RES[s+i]===true)ok++}));return [ok,n]}
function updScore(){const [ok,n]=totals();$('#score').textContent=`Puntos de control: ${ok} correctas de ${n}`;rvRender()}
function rvRender(){const el=$('#review');if(!el)return;el.innerHTML=Object.keys(CHECKS).map(s=>{const t=CHECKS[s].length,ok=CHECKS[s].filter((q,i)=>RES[s+i]===true).length;const sec=$('#'+s);
 return `<div class="rv"><span style="width:200px">${sec?sec.dataset.title:s}</span><div class="meter"><i style="width:${100*ok/t}%;background:${ok==t?'var(--ok)':'var(--acc)'}"></i></div><span>${ok}/${t}</span><button data-go="${s}">ir</button></div>`}).join('')}
$$('.check').forEach(c=>{const s=c.dataset.s,qs=CHECKS[s];if(!qs)return;
 c.innerHTML=`<h4>✅ Punto de control</h4><p class="en">Contesta antes de seguir. Lee siempre la explicación: aunque aciertes, aprendes por qué.</p>`+qs.map((q,i)=>`<div class="q" data-i="${i}"><b>${i+1}. ${q.q}</b>${q.o.map((o,j)=>`<button class="opt" data-j="${j}">${String.fromCharCode(65+j)}) ${o}</button>`).join('')}<div class="fbk"></div></div>`).join('');
 c.onclick=e=>{const b=e.target.closest('button.opt');if(!b||b.disabled)return;const qd=b.closest('.q'),i=+qd.dataset.i,q=qs[i],j=+b.dataset.j,ok=j===q.c;
  $$('button.opt',qd).forEach(x=>{x.disabled=true;if(+x.dataset.j===q.c)x.classList.add('ok')});if(!ok)b.classList.add('bad');
  RES[s+i]=ok;saveRes();updScore();
  qd.querySelector('.fbk').innerHTML=`<div class="fb ${ok?'g':'r'}">${ok?'✅ <b>¡Correcto!</b> ':'❌ <b>No exactamente.</b> '+(q.no[j]?q.no[j]+' ':'')+'<br><b>La respuesta correcta es:</b> '+String.fromCharCode(65+q.c)+') '+q.o[q.c]+'.<br>'} ${ok?'':'<b>Por qué:</b> '}${q.ok}</div><p><button data-retry="1">Repetir esta pregunta</button></p>`};
 c.addEventListener('click',e=>{const r=e.target.closest('[data-retry]');if(!r)return;const qd=r.closest('.q');$$('button.opt',qd).forEach(x=>{x.disabled=false;x.classList.remove('ok','bad')});qd.querySelector('.fbk').innerHTML=''})});
buildNav();updScore();

/* ---------- sp: flujo completo del prototipo ---------- */
(function(){
const PF=[
 {n:'Descargar',ic:'⬇',q:'Trae las publicaciones',tab:['ingested_publication'],st:['raw'],
  qh:'Bajas del BOCM los XML de la ley base y de los actos que la modifican. Una petición cada 10 s (lo exige su robots.txt).',
  i:'Lista de identificadores BOCM (p. ej. BOCM-AAAAMMDD-K).',o:'Archivos XML guardados tal cual + una fila (archivo y huella) en ingested_publication.',
  ej:'Descargas el XML de la «Ley 5/2020» y el de los actos A, B, C y D. Guardas cada archivo y su huella (hash) para poder demostrar de dónde viene.',
  tec:'Python + httpx; carpeta data/raw/; tabla publication.',prod:'Programador diario, almacén S3 inmutable con la firma del PDF, alertas si falta el boletín.'},
 {n:'Clasificar',ic:'🏷',q:'¿Qué tipo de publicación es?',tab:['publication'],st:['db'],
  qh:'Con reglas simples decides si es norma nueva, modificación, corrección u otra cosa que se ignora.',
  i:'Rango, sección (I.A) y título de la publicación.',o:'La fila de publication con su categoría: new · amends · correction · restated_text · ignore.',
  ej:'Título «…por el que se corrige el Acto A» → CORRECCIÓN. Un nombramiento de director general → IGNORAR.',
  tec:'Expresiones regulares sobre el título y el rango (sin IA).',prod:'Igual, más un modelo solo para desempatar leyes ómnibus; resultados medidos con un conjunto anotado.'},
 {n:'Leer la ley original',ic:'📖',q:'Trocea la ley en artículos',tab:['norm','unit','operation','unit_version','version_operation'],st:['db'],
  qh:'Del texto plano sacas «Artículo 1, Artículo 2…» y guardas cada uno como una unidad con su texto y su fecha de inicio.',
  i:'Texto plano de la ley base.',o:'Árbol de unidades con ID interno estable + primera versión de cada una, anotada como operación CREATE.',
  ej:'Salen Art. 1 (objeto), Art. 2 (horario: «abren de 8 a 20 h»), Art. 3 (multas). Cada uno es una versión válida desde 2020-03-02.',
  tec:'Regex sobre el texto; ID interno (no el número del artículo) para sobrevivir a renumeraciones.',prod:'Igual, con revisión humana de anexos y tablas en imagen.'},
 {n:'Extraer operaciones',ic:'✂',q:'Convierte frases en cambios',tab:['operation'],st:['db'],
  qh:'Lees el acto modificador y conviertes cada «Uno., Dos., Tres.» en una fila: acción, objetivo y texto nuevo (lo de entre « »).',
  i:'Texto de un acto que modifica.',o:'Filas en la tabla operation.',
  ej:'«Se añade un artículo 2 bis: «Se permiten las bicicletas…»» → ADD | Ley 5/2020 › art. 2 bis | texto copiado literal.',
  tec:'Gramática de reglas («queda redactado», «se añade», «se suprime»…). La IA, si se usa, solo para lo que las reglas no entiendan, y nunca escribe texto legal.',prod:'Reglas versionadas + IA con evaluación hecha por juristas y muestreo humano.'},
 {n:'Fecha de efecto',ic:'📅',q:'¿Desde cuándo rige?',tab:['operation'],st:['db'],
  qh:'Para cada operación buscas cuándo entra en vigor: fecha explícita, o la disposición final del acto («al día siguiente», «a los tres meses»).',
  i:'La operación y las disposiciones finales del acto.',o:'effect_from en cada operación (o «desconocida» si no se sabe: nunca se inventa).',
  ej:'Acto B publicado el 10-2-2021 dice «a los tres meses» → efecto 10-5-2021, no el 10-2.',
  tec:'Reglas sobre la disposición final.',prod:'Igual; los casos dudosos van a revisión jurídica.'},
 {n:'Aplicar los cambios',ic:'⚙',q:'Reproduce el historial',tab:['unit_version','version_operation'],st:['db'],
  qh:'Tomas la ley original y reproduces las operaciones por orden de fecha. Cada una cierra la versión anterior y abre una nueva, anotando de qué publicación sale.',
  i:'Versiones base + operaciones ordenadas.',o:'Todas las versiones de cada artículo (desde, hasta, procedencia).',
  ej:'Art. 2: versión 1 (Ley, 20 h) → versión 2 (Acto A, 22 h) → la corrección D la deja en 21 h incluso hacia atrás. Art. 2 bis nace el 10-5-2021.',
  tec:'Función pura y determinista: las mismas entradas dan siempre el mismo resultado.',prod:'Reproceso completo desde el almacén crudo cada vez que mejora una regla, comparando antes de publicar.'},
 {n:'Consultar',ic:'🔎',q:'Responde la pregunta del caso',tab:['unit_version'],st:['res'],
  qh:'Dada una norma, un artículo y una fecha, devuelves el texto vigente y las publicaciones de las que sale.',
  i:'norma + artículo + fecha (+ «qué sabíamos» opcional).',o:'Texto en vigor y su lista de procedencia.',
  ej:'«Art. 2 de la Ley 5/2020 el 1-10-2020» → «abren de 8 a 21 h» · procede de Ley 5/2020, Acto A, Corrección D.',
  tec:'Una consulta SQL por rango de fechas + una CLI y un visor sencillo.',prod:'API con autenticación y caché de lectura.'},
 {n:'Comprobar con el BOE',ic:'✅',q:'Mide si aciertas',tab:[],st:['res'],
  qh:'Comparas tus versiones con el consolidado del BOE (solo para comprobar). Cuentas aciertos exactos y explicas cada diferencia.',
  i:'Tus versiones y las del BOE.',o:'Tabla de métricas: coincidencias, diferencias explicadas, cobertura.',
  ej:'De 12 versiones del art. 2, 11 coinciden exactamente; la 12.ª difiere porque el BOE integra la corrección en el original (diferencia explicada).',
  tec:'Comparación de texto normalizado, versión a versión y en cada fecha de cambio.',prod:'Verificación nocturna automática; si cae la coincidencia, se bloquea la nueva versión del analizador.'}];
const STORES={raw:['📁','data/raw/','Archivos tal como los publicó el BOCM'],db:['🗄','SQLite','ingested_publication · publication · norm · unit · operation · unit_version · version_operation'],res:['📄','results/','JSON y Markdown por norma, métricas']};
const TABS=['ingested_publication','publication','norm','unit','operation','unit_version','version_operation'];
const SL=[['1 · Ley sin cambios',[0,2,6],'Descargas la ley base, la troceas y ya puedes consultar cualquier fecha. Es la primera demo y valida toda la tubería con algo trivial.'],
 ['2 · Un cambio (AÑADIR)',[1,3,4,5,6],'Añades clasificar, extraer una operación, su fecha de efecto y aplicar. Aparece el primer cambio en el historial.'],
 ['3 · Más acciones',[3,5],'Sustituir, suprimir, derogar, renumerar y corrección. Cada una solo toca el extractor y el aplicador.'],
 ['4 · Comprobar',[7],'Comparas con el BOE y mides. Ahora sabes lo bueno (y lo malo) que es tu sistema.']];
let cur=-1,prod=false,timer=null;
function render(){
 $('#pfflow').innerHTML=PF.map((s,i)=>`<div class="pfn${i==cur?' on':''}${i<cur?' done':''}" data-i="${i}"><span class="pfi">${s.ic}</span><b>${i+1}. ${s.n}</b><small>${s.q}</small></div>`+(i<PF.length-1?'<span class="pfa">→</span>':'')).join('');
 const hot=cur>=0?PF[cur].st:[];
 $('#pfstores').innerHTML=Object.entries(STORES).map(([k,v])=>`<div class="pfs${hot.includes(k)?' hot':''}"><b>${v[0]} ${v[1]}</b><small>${v[2]}</small></div>`).join('')+
  '<div class="pftabs">'+TABS.map(t=>`<code class="${cur>=0&&PF[cur].tab.includes(t)?'hot':''}">${t}</code>`).join('')+'</div>';
 if(cur<0)return;const s=PF[cur];
 $('#pfdetail').innerHTML=`<div class="pfh"><span class="pfi big">${s.ic}</span><div><div class="tt">${cur+1}. ${s.n}</div><div class="en">${s.qh}</div></div></div>
  <div class="pfio"><div><div class="lbl">Entra</div>${s.i}</div><div class="pfar">→</div><div><div class="lbl">Sale</div>${s.o}</div></div>
  <div class="ej"><b>Ejemplo (Ley de Parques, inventada):</b> ${s.ej}</div>
  <div class="pfm"><div><div class="lbl">Cómo (${prod?'prototipo, para comparar':'prototipo'})</div>${s.tec}</div>${prod?`<div class="pfprod"><div class="lbl">En producción cambiaría</div>${s.prod}</div>`:''}</div>
  <div class="qa"><button class="nav" id="pf_pv" ${cur==0?'disabled':''}>← Anterior</button><button class="nav primary" id="pf_nx" ${cur==PF.length-1?'disabled':''}>Siguiente →</button></div>`}
function go(i){cur=i;render();const p=$('#pf_pv'),n=$('#pf_nx');if(p)p.onclick=()=>go(cur-1);if(n)n.onclick=()=>go(cur+1)}
$('#pfflow').onclick=e=>{const n=e.target.closest('.pfn');if(n){stop();go(+n.dataset.i)}};
function stop(){if(timer){clearInterval(timer);timer=null;$('#pf_play').textContent='▶ Ver el ejemplo de principio a fin'}}
$('#pf_play').onclick=()=>{if(timer){stop();return}$('#pf_play').textContent='⏸ Pausar';go(0);timer=setInterval(()=>{if(cur>=PF.length-1){stop();return}go(cur+1)},4500)};
const setMode=p=>{prod=p;$('#pf_prod').classList.toggle('on',p);$('#pf_proto').classList.toggle('on',!p);render();if(cur>=0)go(cur)};
$('#pf_proto').onclick=()=>setMode(false);$('#pf_prod').onclick=()=>setMode(true);
$('#pfslices').innerHTML=SL.map((s,i)=>`<button data-i="${i}">${s[0]}</button>`).join('');
$('#pfslices').onclick=e=>{const b=e.target.closest('button');if(!b)return;const s=SL[b.dataset.i];$$('#pfslices button').forEach(x=>x.classList.toggle('on',x===b));
 $$('#pfflow .pfn').forEach((n,i)=>n.classList.toggle('sl',s[1].includes(i)));$('#pfslicenote').innerHTML='<b>Pasos que toca:</b> '+s[1].map(i=>PF[i].n).join(', ')+'. '+s[2]};
render();
})();

/* ---------- sp: tablas de la base de datos ---------- */
(function(){
const T={
 ingested_publication:{ic:'📥',why:'Lo que descarga la ingesta: el archivo y su huella. Se escribe una vez y no se modifica nunca. No interpreta nada del contenido.',
  cols:[['pub_id','Identificador BOCM-AAAAMMDD-K (K = posición en el boletín del día).'],['file_path','Dónde está guardado el XML tal cual lo publicó el BOCM.'],['sha256','Huella de los bytes exactos del archivo (64 caracteres hexadecimales): demuestra que no ha cambiado.'],['fetched_at','Cuándo se descargó; vacío si el archivo ya estaba en disco.']],
  rows:[['BOCM-20120615-1','data/raw/BOCM-20120615-1.xml','75894fb1cda69bdf…','(ya estaba)'],['BOCM-20121229-2','data/raw/BOCM-20121229-2.xml','4be12f1a09c3d7e8…','(ya estaba)']],
  fk:'No apunta a nadie: es la tabla de partida.'},
 publication:{ic:'📰',why:'Lo que ya hemos entendido de cada publicación: su tipo, fechas, título y categoría. La rellena la clasificación leyendo el XML guardado. Una publicación ingerida sin fila aquí está «pendiente de clasificar»; con category = ignore está «revisada y descartada».',
  cols:[['pub_id','El mismo identificador; apunta a ingested_publication.'],['doc_type','Tipo de disposición tal como lo etiqueta el BOCM (34 valores posibles; vacío en anuncios). Dato crudo: no se traduce.'],['date_published','Día en que sale en el BOCM.'],['date_signed','Día en que se firma la norma (el «de 12 de junio» del nombre). NO es la entrada en vigor.'],['title','Título oficial.'],['category','Reduce los 34 valores de doc_type a los que nos importan: new (norma que nace), amends (modifica otra), correction, restated_text (texto refundido) o ignore.']],
  rows:[['BOCM-20120615-1','LEY','2012-06-15','2012-06-12','Ley 2/2012, de 12 de junio, de Dinamización de la Actividad Comercial…','new'],['BOCM-20121229-2','LEY','2012-12-29','2012-12-28','Ley 8/2012, de 28 de diciembre, de Medidas Fiscales y Administrativas','new']],
  fk:'pub_id → ingested_publication.pub_id'},
 norm:{ic:'📘',why:'Una fila por norma que consolidamos.',
  cols:[['norm_id','Identificador interno.'],['norm_type','law, decree, legislative_decree u order.'],['number','Número oficial, p. ej. 2/2012.'],['title','Título corto.'],['base_pub_id','Publicación donde nació la norma (category = new) o, en algunos casos, la de su texto refundido (restated_text), que reúne la norma y sus cambios y pasa a ser el nuevo punto de partida. La base de datos lo comprueba.'],['eli','Identificador europeo estable de legislación: una URL única y predecible por norma.']],
  rows:[['N1','law','2/2012','Dinamización de la Actividad Comercial en la Comunidad de Madrid','BOCM-20120615-1','bocm.es/eli/es-md/l/2012/06/12/2']],
  fk:'base_pub_id → publication.pub_id'},
 unit:{ic:'🧩',why:'Cada pieza de una norma (artículo, apartado, disposición). Guarda solo lo estable; la designación y el texto, que cambian, viven en la versión. Así renumerar no rompe nada.',
  cols:[['unit_id','Identificador interno que no cambia nunca, aunque se renumere.'],['norm_id','A qué norma pertenece.'],['unit_type','title, chapter, section, article, paragraph (apartado), letter (letra), additional_provision, transitional_provision, repealing_provision, final_provision o annex.'],['parent_id','Unidad que la contiene (vacío = cuelga de la norma).'],['position','Posición dentro del padre. (No se llama «order» porque es palabra reservada de SQL.)']],
  rows:[['u-002','N1','article','(la norma)','2'],['u-003','N1','article','(la norma)','3'],['u-040','N1','final_provision','(la norma)','40']],
  fk:'norm_id → norm.norm_id · parent_id → unit.unit_id'},
 operation:{ic:'✂',why:'Cada instrucción leída de una publicación, incluida la de «nace la norma» (create). Es lo que produce el extractor y de ella sale la procedencia de cada versión.',
  cols:[['op_id','Identificador de la operación.'],['source_pub_id','Publicación de donde se leyó la instrucción.'],['instruction','La frase original, copiada literal, para poder auditar.'],['op_type','create (nace la norma), add, replace (sustituir un trozo entero), delete (suprimir), repeal (derogar), renumber, replace_text («donde dice… debe decir») o correct (corrección de errores).'],['target','Qué parte de qué norma cambia, de lo grande a lo pequeño.'],['new_text','Lo que va entre « », copiado literal de la fuente (nunca escrito por IA).'],['effect_from','Fecha en que el cambio empieza a regir.'],['effect_type','De dónde sale esa fecha: explicit (la dice la propia instrucción), entry_into_force_clause (la dice la disposición final del acto) o unknown (no se pudo deducir; nunca se inventa).'],['effect_ref','Disposición o frase exacta que justifica esa fecha, en texto libre.'],['method','Quién la extrajo: rule, ai o human.'],['status','En qué punto está: applied, pending_review o rejected.']],
  rows:[['op-000','BOCM-20120615-1','(texto original de la ley)','create','Ley 2/2012 (entera)','(la ley completa)','2012-07-15','entry_into_force_clause','DF 7ª de la Ley 2/2012: «al mes de su publicación»','rule','applied'],['op-001','BOCM-20121229-2','«Se adiciona al Capítulo II de la Ley 2/2012… un nuevo artículo 2 bis…»','add','Ley 2/2012 › cap. II › art. 2 bis','«Artículo 2 bis. Licencias urbanísticas. El régimen jurídico aplicable a la inexigibilidad de licencias…»','2013-01-01','entry_into_force_clause','DF 3ª.1 de la Ley 8/2012','rule','applied']],
  fk:'source_pub_id → publication.pub_id'},
 unit_version:{ic:'🕰',why:'La tabla derivada: una fila por cada versión de cada unidad, con su rango de vigencia. No se edita a mano; se reconstruye reproduciendo las operaciones. Responde a «¿qué decía X el día D?». De dónde sale cada versión se ve en version_operation.',
  cols:[['version_id','Identificador de la versión.'],['unit_id','De qué unidad es esta versión.'],['designation','Cómo se llama la unidad en este tramo («Artículo 2 bis»); puede cambiar si se renumera.'],['content','Texto completo de la unidad mientras esta versión rige.'],['valid_from','Primer día en que está en vigor.'],['valid_until','Último día en que rige; vacío si sigue vigente (también se cierra cuando una derogación la elimina).']],
  rows:[['v-001','u-002','Artículo 2','Ámbito de aplicación. 1. La presente ley será de aplicación a las actividades comerciales minoristas…','2012-07-15','null'],['v-002','u-003','Artículo 2 bis','Licencias urbanísticas. El régimen jurídico aplicable a la inexigibilidad de licencias…','2013-01-01','null']],
  fk:'unit_id → unit.unit_id'},
 version_operation:{ic:'🔗',why:'Tabla de enlace: qué operaciones dieron origen a cada versión. Una versión puede salir de varias (p. ej. un acto y una corrección posterior que lo arregla). De aquí sale la procedencia: versión → operación → source_pub_id.',
  cols:[['version_id','La versión.'],['op_id','Una de las operaciones de las que sale. Con ella se llega a operation.source_pub_id, la publicación del BOCM.']],
  rows:[['v-001','op-000'],['v-002','op-001']],
  fk:'version_id → unit_version.version_id · op_id → operation.op_id'}};
const ORD=Object.keys(T);let cur='publication';
const LINK=[['publication','norm','crea la norma (base_pub_id)'],['norm','unit','tiene unidades'],['publication','operation','genera operaciones'],['operation','unit_version','se reproducen y crean…'],['unit','unit_version','…versiones de cada unidad']];
function show(k){cur=k;
 $$('#pdbtabs button').forEach(b=>b.classList.toggle('on',b.dataset.k==k));
 $$('#pdbmap .pdbn').forEach(b=>b.classList.toggle('on',b.dataset.k==k));
 const t=T[k];
 $('#pdbview').innerHTML=`<p class="es"><b>${t.ic} ${k}</b> — ${t.why}</p><div class="pdbscroll"><table class="pdbt"><thead><tr>${t.cols.map(c=>`<th title="${esc(c[1])}">${c[0]}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 <p class="en"><b>Apunta a:</b> ${t.fk}</p>
 <details class="gx"><summary>¿Qué significa cada columna?</summary><ul>${t.cols.map(c=>`<li><code>${c[0]}</code>: ${c[1]}</li>`).join('')}</ul></details>`}
$('#pdbtabs').innerHTML=ORD.map(k=>`<button data-k="${k}">${T[k].ic} ${k}</button>`).join('');
$('#pdbmap').innerHTML=`<div class="pdbrow">${['ingested_publication','publication','norm','unit'].map(k=>`<span class="pdbn" data-k="${k}">${T[k].ic} ${k}</span>`).join('<span class="pdba">→</span>')}</div>
 <div class="pdbrow"><span class="pdbn" data-k="operation">${T.operation.ic} operation</span><span class="pdba">→</span><span class="pdbn" data-k="version_operation">${T.version_operation.ic} version_operation</span><span class="pdba">←</span><span class="pdbn" data-k="unit_version">${T.unit_version.ic} unit_version</span></div>
 <div class="en">La ingesta escribe en <b>ingested_publication</b>; la clasificación la promueve a <b>publication</b> · publication → norm (crea) · norm → unit (contiene) · publication → operation (genera, incluida la que crea la norma) · operation y unit_version se enlazan en version_operation: de qué operaciones sale cada versión</div>`;
$('#pdbtabs').onclick=e=>{const b=e.target.closest('button');if(b)show(b.dataset.k)};
$('#pdbmap').onclick=e=>{const b=e.target.closest('.pdbn');if(b)show(b.dataset.k)};
const Q=[['2012-12-30',{a:'No existe todavía.',w:'La Ley 8/2012 ya está <b>publicada</b> (29-12-2012), pero el artículo 2 bis <b>entra en vigor el 1-1-2013</b>. La consulta busca en <code>unit_version</code> filas con <code>valid_from ≤ 2012-12-30</code> para la unidad u-003: no hay ninguna. Si usáramos la fecha de publicación daríamos una respuesta equivocada.'}],
 ['2013-01-02',{a:'Existe: «Licencias urbanísticas. El régimen jurídico aplicable a la inexigibilidad de licencias…»',w:'La fila de u-003 tiene <code>valid_from = 2013-01-01 ≤ 2013-01-02</code> y <code>valid_until</code> vacía. Procedencia: <code>version_operation</code> → <b>op-001</b> → <code>source_pub_id</code> = <b>BOCM-20121229-2</b> (Ley 8/2012).'}],
 ['2012-07-01',{a:'No existe. Tampoco la propia Ley 2/2012.',w:'La Ley 2/2012 se publicó el 15-6-2012 pero entra en vigor «al mes de su publicación»: <code>valid_from = 2012-07-15</code>. El 1-7-2012 ninguna de sus unidades tiene versión vigente.'}]];
$('#pdbq').innerHTML=Q.map((q,i)=>`<button data-i="${i}">${q[0]}</button>`).join('');
$('#pdbq').onclick=e=>{const b=e.target.closest('button');if(!b)return;$$('#pdbq button').forEach(x=>x.classList.toggle('on',x===b));const q=Q[b.dataset.i];
 $('#pdbans').innerHTML=`<div class="tt">${q[0]} → ${q[1].a}</div><p>${q[1].w}</p>`;show('unit_version')};
show('publication');
})();

/* ---------- sc: explorador del código ---------- */
(function(){
const C=window.CODE;if(!C||!$('#cxmap'))return;
const F=Object.fromEntries(C.files.map(f=>[f.file,f]));
const KW_PY=/\b(def|class|return|if|elif|else|try|except|finally|raise|import|from|as|with|not|in|is|None|True|False|for|while|pass|and|or|lambda)\b/;
const KW_SQL=/\b(CREATE|TABLE|INDEX|TRIGGER|PRIMARY|KEY|NOT|NULL|REFERENCES|CHECK|UNIQUE|DEFAULT|ON|BEFORE|INSERT|UPDATE|OF|WHEN|BEGIN|END|SELECT|FROM|WHERE|EXISTS|AND|IN|TEXT|INTEGER|RAISE|ABORT|COALESCE)\b/;
function hl(code,sql){
 const kw=sql?KW_SQL:KW_PY,cm=sql?'--.*':'#.*';
 const re=new RegExp('('+cm+')|("""[\\s\\S]*?"""|\'[^\'\\n]*\'|"[^"\\n]*")|'+kw.source,'g');
 let out='',last=0,m;
 while((m=re.exec(code))){out+=esc(code.slice(last,m.index));
  out+=m[1]!==undefined?`<span class="c">${esc(m[0])}</span>`:m[2]!==undefined?`<span class="s">${esc(m[0])}</span>`:`<span class="k">${esc(m[0])}</span>`;
  last=m.index+m[0].length}
 return out+esc(code.slice(last))}
let curF='cli.py',curP=null,step=0;
function mapRender(){
 const f=F[curF];
 $('#cxmap').innerHTML=C.files.map(g=>g.file).map((n,i,arr)=>{const g=F[n];
  const cls=n===curF?'on':f.deps.includes(n)?'uses':f.usedBy.includes(n)?'usedby':'';
  return `<div class="cxn ${cls}" data-f="${n}"><b>${n}</b><small>${g.role}</small></div>`+(i<arr.length-1?'<span class="cxa">·</span>':'')}).join('')+
  '<div class="en" style="flex-basis:100%;text-align:center"><span class="chip" style="background:#e8f7ee">verde = lo que usa el archivo elegido</span> <span class="chip" style="background:#fff6e0">naranja = quién lo usa</span></div>'}
function fileRender(){
 const f=F[curF];
 $('#cxfile').innerHTML=`<div><span class="tt">src/bocm_consol/${f.file}</span><span class="role">${f.role}</span> <span class="en">${f.lines} líneas · ${f.parts.length} partes</span></div>
  <p style="margin:6px 0">${esc(f.purpose).replace(/`([^`]+)`/g,'<code>$1</code>')}</p>
  <div class="dep"><b>Usa a:</b> ${f.deps.length?f.deps.map(d=>`<span class="chip" data-f="${d}">${d}</span>`).join(' '):'<span class="en">nadie (no importa otros archivos del proyecto)</span>'}</div>
  <div class="dep"><b>Lo usan:</b> ${f.usedBy.length?f.usedBy.map(d=>`<span class="chip" data-f="${d}">${d}</span>`).join(' '):'<span class="en">ningún otro archivo (es un punto de entrada)</span>'}</div>`;
 $('#cxparts').innerHTML=f.parts.map((p,i)=>`<button data-i="${i}" class="${curP===i?'on':''}">${esc(p.name)}<small>${esc(p.kind)}</small></button>`).join('')}
const md=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*([^*]+)\*/g,'<i>$1</i>');
function partRender(){
 const f=F[curF],p=curP==null?null:f.parts[curP];
 if(!p){$('#cxpart').innerHTML='<div class="en">Elige una parte de la lista de la izquierda para ver su código y qué hace.</div>';return}
 const sql=p.kind.startsWith('SQL'),start=p.lines?p.lines[0]:null;
 $('#cxpart').innerHTML=`<div><span class="tt">${esc(p.name)}</span><span class="kind">${esc(p.kind)}</span> ${p.lines?`<span class="en">líneas ${p.lines[0]}–${p.lines[1]}</span>`:'<span class="en">SQL generado desde enums.py</span>'}</div>
  <div class="lbl">Qué hace</div><div>${md(p.what)}</div>
  <div class="lbl">Por qué está así</div><div>${md(p.why)}</div>
  ${p.steps.length?`<div class="lbl">Paso a paso</div><ol>${p.steps.map(s=>`<li>${md(s)}</li>`).join('')}</ol>`:''}
  <div class="lbl">El código real</div><div class="cxcode">${p.code.split('\n').map((l,i)=>`<div class="ln"><span class="no">${start!=null?start+i:''}</span><span class="tx">${hl(l,sql)||' '}</span></div>`).join('')}</div>`}
function selectFile(n,keepPart){curF=n;if(!keepPart)curP=null;mapRender();fileRender();partRender()}
function selectPart(file,name){curF=file;curP=F[file].parts.findIndex(p=>p.name===name);mapRender();fileRender();partRender()}
$('#cxmap').onclick=e=>{const n=e.target.closest('.cxn');if(n){stopFlow();selectFile(n.dataset.f)}};
$('#cxfile').onclick=e=>{const n=e.target.closest('.chip[data-f]');if(n){stopFlow();selectFile(n.dataset.f)}};
$('#cxparts').onclick=e=>{const b=e.target.closest('button');if(b){stopFlow();curP=+b.dataset.i;fileRender();partRender()}};
function stopFlow(){$$('#cxsteps li').forEach(l=>l.classList.remove('on'));$('#cxflownote').textContent=''}
let FL=C.flows[0].steps;
$('#cxflows').innerHTML=C.flows.map((f,i)=>`<button data-i="${i}" class="${i?'':'on'}">${esc(f.title)}</button>`).join('');
function drawSteps(){$('#cxsteps').innerHTML=FL.map((s,i)=>`<li data-i="${i}"><b>${i+1}</b><span>${esc(s.title)}</span></li>`).join('')}
function goStep(i){step=Math.max(0,Math.min(FL.length-1,i));const s=FL[step];
 selectPart(s.file,s.part);
 $$('#cxsteps li').forEach((l,n)=>{l.classList.toggle('on',n===step);l.classList.toggle('done',n<step)});
 $('#cxflownote').innerHTML='<b>'+(step+1)+'. '+esc(s.title)+'</b> — '+md(s.text);
 $('#cx_prev').disabled=step==0;$('#cx_next').disabled=step==FL.length-1}
$('#cxflows').onclick=e=>{const b=e.target.closest('button');if(!b)return;FL=C.flows[+b.dataset.i].steps;
 $$('#cxflows button').forEach(x=>x.classList.toggle('on',x===b));drawSteps();goStep(0)};
$('#cxsteps').onclick=e=>{const l=e.target.closest('li');if(l)goStep(+l.dataset.i)};
$('#cx_prev').onclick=()=>goStep(step-1);$('#cx_next').onclick=()=>goStep(step+1);
drawSteps();
goStep(0);
})();

/* ---------- resultados y metodología ---------- */
(function(){const R=window.RESULTS,P=window.REPORT;if(!R||!P||!$('#rs_nums'))return;
 const md=t=>esc(t).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/\*([^*]+)\*/g,'<i>$1</i>');
 const n=R.nums,card=(v,l)=>`<div class="card"><div style="font-size:26px;font-weight:700">${v}</div><div class="en">${l}</div></div>`;
 $('#rs_nums').innerHTML=card(n.norms,'leyes reconstruidas')+card(n.units,'unidades (artículos, apartados, letras…)')+card(n.pubs,'publicaciones del BOCM leídas')+card(n.ops,'cambios extraídos')+card(n.corr,'correcciones de errores')+card(n.review,'operaciones en revisión humana')+card(n.full_same+'/'+n.full_checked,'artículos × fechas idénticos al BOE')+card(n.tests,'pruebas automáticas');
 const ok=b=>b?'<span style="color:#2a7a3b">✓</span>':'<span style="color:#b3261e">✗</span>';
 $('#rs_table').innerHTML='<table class="tbl" style="width:100%;border-collapse:collapse"><tr><th align="left">Ley</th><th>Unidades</th><th>Cambios</th><th>Correcciones</th><th>En revisión</th><th>Fechas vs BOE</th><th>Artículos vs BOE</th><th>Texto nuevo vs BOE</th><th>Texto completo vs BOE</th></tr>'+R.rows.map(r=>`<tr><td><b>${esc(r.law)}</b></td><td align="center">${r.units}</td><td align="center">${r.changes}</td><td align="center">${r.corrections}</td><td align="center">${r.review}</td><td align="center">${ok(r.dates_ok)} ${r.dates}</td><td align="center">${ok(r.arts_ok)} ${r.arts}</td><td align="center">${ok(r.text_ok)} ${r.text}</td><td align="center">${ok(r.full_ok)} ${r.full}${r.full_known||r.full_defect?` <small>(${r.full_known+r.full_defect} explicados)</small>`:''}</td></tr>`).join('')+'</table><p class="en">«2/2» = nuestro sistema encuentra 2 de las 2 que dice el BOE. Los tres «puntos» de la Ley 4/2012 están en revisión (ver limitaciones).</p>';
 $('#rs_method').innerHTML=P.method.map(([t,d])=>`<li><b>${esc(t)}.</b> ${md(d)}</li>`).join('');
 $('#rs_chal').innerHTML=P.chal.map(([t,q,a,l])=>`<details class="gx"><summary>${esc(t)}</summary><p><b>Qué pasaba.</b> ${md(q)}</p><p><b>Cómo se resolvió.</b> ${md(a)}</p><p><b>Qué aprendimos.</b> ${md(l)}</p></details>`).join('');
 $('#rs_find').innerHTML='<ul>'+P.find.map(x=>`<li>${md(x)}</li>`).join('')+'</ul>';
 $('#rs_lim').innerHTML='<ul>'+P.lim.map(x=>`<li>${md(x)}</li>`).join('')+'</ul>';
})();
})();
