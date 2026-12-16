export const prefix = 'BOWDECK1:'
export const services = [
 ['Identidade visual','Desenhamos o logotipo, definimos cores e tipografias e reunimos as aplicações em um guia de marca.'],
 ['Social media','Planejamos as pautas do mês e criamos artes, carrosséis e legendas para cada canal.'],
 ['Sites e landing pages','Escrevemos os textos, desenhamos as telas e desenvolvemos uma página responsiva com contato direto.'],
 ['Tráfego pago','Estruturamos as campanhas, acompanhamos o custo por contato e ajustamos os anúncios. Verba de mídia à parte.'],
 ['Vídeo e motion design','Criamos o roteiro, editamos o material e animamos textos e elementos da marca.'],
 ['Rádio indoor','Produzimos chamadas, vinhetas e uma programação para o ponto de venda.'],
 ['Planejamento estratégico','Mapeamos público, canais e prioridades e montamos o calendário de ações.'],
 ['Serviço personalizado','']
]
export function model(){
 return {company:'',slug:'',accent:'#ff422a',light:false,slides:[

 {label:'Capa',menu:'Proposta',title:'Proposta\ncriativa',body:'Preparada para',items:[]},
 {label:'Boas-vindas',inverse:true,layout:'split',title:'Olá,\n{empresa}.',body:'Queremos que quem encontre a sua marca no Instagram reconheça a mesma empresa ao entrar na loja. Preparamos um plano para ligar esses dois momentos.',items:[]},
 {label:'Diagnóstico',inverse:true,title:'De onde partimos',body:'',items:[['Marca','O atendimento próximo é uma das razões pelas quais os clientes voltam.'],['Desafio','As peças mudam de estilo a cada campanha. Sem o logotipo, fica difícil reconhecer a marca.'],['Objetivo','Levar a personalidade da loja para todos os pontos de contato.']]},
 {label:'Conceito',layout:'idea',title:'Marca',body:'Queremos que as pessoas reconheçam a {empresa} antes mesmo de ler o nome.',items:[['Uma cor na vitrine, o jeito de escrever uma legenda e o ritmo de um vídeo contam a mesma história.','']]},
 {label:'Metodologia',layout:'method',title:'Nossa metodologia',body:'',items:[['Estratégia','Mercado\nPúblico\nConcorrência\nPosicionamento','Partimos de quem compra e do que motiva a escolha.'],['Expressão','Tom de voz\nIdentidade visual\nConteúdo','Damos forma à personalidade da marca.'],['Presença','Redes sociais\nCampanhas\nPonto de venda','Levamos essa identidade para o dia a dia.']]},
 {label:'Processo',menu:'Etapas',layout:'steps',title:'Etapas',body:'Da primeira conversa ao lançamento.',items:[['Imersão','Reunimos referências e ouvimos a equipe.',''],['Pesquisa','Analisamos o público e o mercado.',''],['Estratégia','Definimos posicionamento e mensagens.',''],['Direção criativa','Apresentamos referências de estilo, cor e fotografia.',''],['Identidade visual','Desenvolvemos a marca e suas variações.',''],['Aplicações','Criamos as primeiras peças para as redes sociais.',''],['Entrega','Organizamos o guia e os arquivos finais.','']]},
 {label:'Cronograma',layout:'schedule',title:'Cronograma',body:'Alinhamos o início de cada fase com vocês.',items:[]},
 {label:'Escopo',menu:'Entregáveis',layout:'deliver',title:'Entregáveis',body:'Identidade visual e conteúdo para redes sociais.',items:['Diagnóstico da marca','Análise da concorrência','Perfil do público','Posicionamento','Direção de arte','Tom de voz','Logotipo principal','Versões do logotipo','Paleta de cores','Tipografia','Elementos gráficos','Aplicações da marca','Modelos para o feed','Modelos para stories','Guia de marca','Arquivos finais'].map(t=>[t,''])},
 {label:'Investimento',menu:'Investimento',layout:'price',title:'A combinar',body:'Identidade visual e aplicações para o lançamento da marca nos canais digitais.',items:[['À vista','A combinar'],['Parcelamento','A combinar'],['Validade','A combinar']]},
 {label:'Serviços adicionais',layout:'extras',title:'Bow Plus',body:'Serviços opcionais, com orçamento separado.',items:[['Landing page','Uma página para apresentar sua oferta e receber contatos.'],['Tráfego pago','Campanhas para alcançar novos públicos.'],['Vídeo e motion','Roteiro, edição e animação para a sua campanha.'],['Rádio indoor','Chamadas e vinhetas para a loja.']]},
 {label:'Próximos passos',menu:'Fechamento',inverse:true,layout:'timeline',title:'Próximos passos',body:'',items:[['Escopo','Confirmamos juntos as entregas e os valores.'],['Materiais','Reunimos os arquivos e referências da marca.'],['Agenda','Marcamos a conversa de início.']]},
 {label:'Quem somos',inverse:true,layout:'team',title:'BØW Studio',body:'Nossa história começou em Rio Claro, SP, quando reunimos três especialidades em um só estúdio. Alex cuida da criação e do design digital, Julio da mídia paga e Davi do marketing e da comunicação.\n\nTrabalhamos juntos desde a primeira conversa. Assim, a ideia que dá forma à marca também orienta o conteúdo e as campanhas.',items:[['Alex','Criação e UI/UX'],['Julio','Tráfego pago'],['Davi','Marketing e comunicação']]},
 {label:'Portfólio',layout:'gallery',title:'Portfólio',body:'',items:[['Identidade visual',''],['Landing pages',''],['Social media',''],['Audiovisual',''],['Tráfego pago','']],link:'https://www.instagram.com/b0w.studio/',cta:'@b0w.studio'},
 {label:'Contato',layout:'end',title:'Obrigado!',body:'@b0w.studio',items:[],link:'mailto:bowstudiorioclaro@gmail.com',cta:'bowstudiorioclaro@gmail.com'}
 ] as Slide[]}
}
export type Slide={menu?:string,layout?:string,inverse?:boolean,label:string,title:string,body:string,items:string[][],image?:string,link?:string,cta?:string}
export type Proposal=ReturnType<typeof model>
export const slugify=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,70).replace(/^-|-$/g,'')||'empresa'
export const safe=(s?:string)=>!!s && /^https:\/\/[^\s]+$/i.test(s)
export const contact=(s?:string)=>safe(s)||!!s&&/^mailto:[^\s?]+@[^\s?]+$/i.test(s)
export async function pack(p:Proposal){
 const buf=await new Response(new Blob([JSON.stringify(p)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
 return btoa(Array.from(new Uint8Array(buf),n=>String.fromCharCode(n)).join('')).replaceAll('/','_').replaceAll('+','-').replace(/=+$/,'')
}
export async function unpack(s:string):Promise<Proposal>{
 if(s.length>150000) throw Error()
 const b=Uint8Array.from(atob(s.replaceAll('_','/').replaceAll('-','+')),c=>c.charCodeAt(0))
 const stream=new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
 let json=''
 const decoder=new TextDecoder()
 for(;;){const {done,value}=await stream.read();if(done)break
 json+=decoder.decode(value,{stream:true});if(json.length>250000){await stream.cancel();throw Error()}}
 const p=JSON.parse(json+decoder.decode()) as Proposal
 if(!/^#[a-f0-9]{6}$/i.test(p.accent)||typeof p.company!=='string'||!Array.isArray(p.slides)||!p.slides.length||
 !p.slides.every(x=>Array.isArray(x.items)&&x.items.every(a=>Array.isArray(a)&&a.every(v=>typeof v==='string'))&&[x.menu??"",x.layout??"",x.label,x.title,x.body,x.link??'',x.cta??'',x.image??''].every(v=>typeof v==='string')))throw Error()
 return p
}


export const layouts = [
 ['idea','Conceito central'],['method','Metodologia em círculos'],['steps','Etapas e dias úteis'],['schedule','Cronograma das etapas'],['deliver','Grade de entregáveis'],['extras','Serviços adicionais'],['team','Quem somos'],['gallery','Portfólio'],
 ['grid','Colunas'],['split','Título e texto lado a lado'],['statement','Destaque'],
 ['rows','Lista numerada'],['timeline','Linha do tempo'],['price','Investimento'],['end','Encerramento']
]
export function chapters(slides:Slide[]){
 const legacy=slides.every(s=>s.menu===undefined)
 return slides.flatMap((s,i)=>{
   const label=s.menu?.trim() || (legacy?s.label:'') || (!i?'Proposta':'')
   return label?[{label,i}]:[]
 })
}

export function present(root:HTMLElement,p:Proposal,logo:string,initial=0,close?:()=>void){
 let index=initial, light=p.light
 const num=(i:number)=>String(i).padStart(2,'0')
 root.replaceChildren()
 root.className='bwDeck'
 root.style.setProperty('--accent',p.accent)
 function el(tag:string,parent:HTMLElement,cls='',text=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=text.replaceAll('{empresa}',()=>p.company);parent.append(e);return e
 }
 function btn(parent:HTMLElement,text:string,action:()=>void,name=text){
 const b=el('button',parent,'',text);b.setAttribute('aria-label',name);b.onclick=action;return b
 }

 const meter=el('div',root,'meter')
 const head=el('header',root)
 const mark=el('img',head) as HTMLImageElement;mark.src=logo;mark.alt='BØW Studio'
 const name=el('span',head),counter=el('span',head)
 if(close)btn(head,'Fechar ×',close)
 const main=el('main',root);main.setAttribute('aria-live','polite')
 const foot=el('footer',root)
 const prev=btn(foot,'←',()=>draw(index-1),'Anterior')
 const nav=el('nav',foot)
 nav.setAttribute('aria-label','Seções da proposta')
 const tabs=chapters(p.slides).map(({label,i})=>({i,b:btn(nav,label,()=>draw(i))}))
 const theme=btn(foot,'◐ Inverter',()=>{light=!light;paint()},'Inverter tema')
 const next=btn(foot,'→',()=>draw(index===p.slides.length-1?0:index+1),'Próximo')
 function paint(){
   const paper=light!==!!p.slides[index].inverse
   root.classList.toggle('paper',paper)
   theme.setAttribute('aria-pressed',String(paper))
 }
 const pointer=el('div',root,'bwPointer')
 pointer.setAttribute('aria-hidden','true')
 pointer.innerHTML='<div><svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M4 10H16M11 5L16 10L11 15" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const back=(x:number)=>index>0&&x<innerWidth*.30
 let x=0,y=0,tx=0,ty=0,raf=0,visible=false
 function glide(){
   const k=reduced.matches?1:.21
   x+=(tx-x)*k;y+=(ty-y)*k
   pointer.style.transform='translate3d('+x+'px,'+y+'px,0)'
   raf=Math.abs(tx-x)+Math.abs(ty-y)>.12?requestAnimationFrame(glide):0
 }
 function hide(){
   visible=false;root.classList.remove('tracking')
   cancelAnimationFrame(raf);raf=0
 }
 function follow(e:PointerEvent){
   if(e.pointerType!=='mouse'){hide();return}
   tx=e.clientX;ty=e.clientY
   if(!visible){visible=true;x=tx;y=ty;root.classList.add('tracking')}
   pointer.classList.toggle('reverse',back(tx))
   if(!raf)glide()
 }
 const events=new AbortController(),opts={signal:events.signal}
 let downX=0,downY=0,pressed=false,dragged=false
 root.addEventListener('dragstart',e=>e.preventDefault(),opts)
 root.addEventListener('pointerdown',e=>{
   pressed=true;dragged=false;downX=e.clientX;downY=e.clientY
 },opts)
 root.addEventListener('pointermove',e=>{
   if(pressed&&Math.hypot(e.clientX-downX,e.clientY-downY)>7)dragged=true
   follow(e)
 },opts)
 window.addEventListener('pointerup',()=>{pressed=false},opts)
 window.addEventListener('pointercancel',()=>{pressed=false;dragged=true},opts)
 root.addEventListener('click',e=>{
   if(dragged&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
 },{...opts,capture:true})
 root.addEventListener('pointerleave',hide,opts)
 window.addEventListener('blur',hide,opts)
 let startX=0,startY=0,swiped=false
 root.addEventListener('touchstart',e=>{
   swiped=e.touches.length!==1
   startX=e.touches[0].clientX;startY=e.touches[0].clientY
 },opts)
 main.addEventListener('touchend',e=>{
   if(swiped||e.touches.length)return
   const dx=e.changedTouches[0].clientX-startX
   if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-startY)){
     swiped=true;draw(index+(dx<0?1:-1))
   }
 },opts)
 root.addEventListener('click',e=>{
   if((e.target as Element).closest('button,a,nav')||window.getSelection()?.toString())return
   if(swiped&&!visible){swiped=false;return}
   draw(index+(back(e.clientX)?-1:1))
 },opts)

 let exitLayer:HTMLElement|undefined
 let incoming:Animation|undefined
 let countFrame=0
 const slideEase='cubic-bezier(.77,0,.18,1)'
 function leave(direction:number){
   cancelAnimationFrame(countFrame)
   exitLayer?.remove()
   incoming?.cancel()
   const old=main.firstElementChild
   if(!old||reduced.matches)return false
   old.querySelectorAll<HTMLElement>('.bwCount').forEach(el=>{el.textContent=el.dataset.final||''})
   const box=main.getBoundingClientRect()
   const layer=el('div',root,'bwPrevious')
   layer.inert=true
   layer.setAttribute('aria-hidden','true')
   Object.assign(layer.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'})
   const scroll=main.scrollTop
   layer.append(old)
   layer.scrollTop=scroll
   const motion=layer.animate([{transform:'translateX(0)'},{transform:'translateX('+(-direction*100)+'vw)'}],{duration:1150,easing:slideEase,fill:'forwards'})
   motion.onfinish=()=>layer.remove()
   exitLayer=layer
   return true
 }
 function reveal(wrap:HTMLElement,dir:number,changing:boolean){
   if(reduced.matches||!wrap.querySelectorAll)return
   if(changing){
     incoming=main.animate([{transform:'translateX('+dir*100+'vw)'},{transform:'translateX(0)'}],{duration:1150,easing:slideEase})
   }
   const start=changing?510:0
   const stagger=(selector:string,delay:number,gap:number)=>{
     wrap.querySelectorAll<HTMLElement>(selector).forEach((node,n)=>{
       node.style.animationDelay=(start+delay+Math.min(n,16)*gap)+'ms'
     })
   }
   stagger('h1>span',0,60)
   stagger('.intro,.recipient',180,0)
   stagger('.bwHint,.recap,.duration,.signature,.sheet>a',280,80)
   stagger('article',wrap.dataset.layout==='price'?400:160,100)
   stagger('.phase',100,80)
   stagger('.bar',250,85)
   stagger('.circles span',290,65)
   stagger('figure',100,120)
   stagger('.teamMark,.sheet>small,h1>i',65,60)
   const counters:Array<()=>boolean>=[]
   function count(node:HTMLElement,amount:number,precision:number,delay:number,format:(n:number)=>string){
     const target=node.textContent||''
     const since=performance.now()+start+delay
     node.setAttribute('aria-label',target)
     node.dataset.final=target
     node.classList.add('bwCount')
     const digits=el('bdi',node,'')
     node.replaceChildren(digits)
     const scale=10**precision
     counters.push(()=>{
       const progress=Math.min(1,Math.max(0,(performance.now()-since)/1450))
       const value=Math.round(amount*(1-(1-progress)**4)*scale)/scale
       digits.textContent=progress===1?target:format(value)
       return progress<1
     })
   }
   const days=wrap.querySelector<HTMLElement>('.duration b')
   if(days)count(days,Number(days.textContent),0,420,String)
   const price=wrap.querySelector<HTMLElement>('h1>span:only-child')
   const match=price?.textContent?.match(/^(R\$\s*)(\d{1,3}(?:\.\d{3})+|\d+)(,\d{2})?$/)
   if(wrap.dataset.layout==='price'&&price&&match){
     const precision=match[3]?2:0
     const money=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:precision,maximumFractionDigits:precision})
     const amount=Number(match[2].replaceAll('.','')+(match[3]||'').replace(',','.'))
     if(Number.isSafeInteger(Math.round(amount*100)))count(price,amount,precision,120,v=>match[1]+money.format(v))
   }
   function tick(){
     if(counters.map(run=>run()).some(Boolean))countFrame=requestAnimationFrame(tick)
   }
   tick()
 }
 function draw(i:number){
   if(i<0||i>=p.slides.length||(main.childElementCount&&i===index))return

   const direction=i>index?1:-1
   const changing=leave(direction)
   index=i
   const slide=p.slides[index],last=index===p.slides.length-1
   paint()
   pointer.classList.toggle('reverse',back(tx))
   meter.style.width=100*index/Math.max(1,p.slides.length-1)+'%'
   name.textContent=index?p.company:'Proposta comercial'
   counter.textContent=num(index+1)+' / '+num(p.slides.length)
   prev.toggleAttribute('disabled',!index)
   next.textContent=last?'↺':'→'
   next.setAttribute('aria-label',last?'Voltar ao início':'Próximo')
   tabs.forEach(({b,i:start},j)=>{
     const active=start<=index&&index<(tabs[j+1]?.i??Infinity)
     b.classList.toggle('on',active)
     if(active){
       b.setAttribute('aria-current','step')
       nav.scrollLeft=b.offsetLeft-nav.clientWidth/2+b.offsetWidth/2
     }else b.removeAttribute('aria-current')
   })
   main.replaceChildren()
   main.scrollTop=0

 const wrap=el('div',main,index?'sheet':'sheet cover')
 if(index&&layouts.some(([v])=>v===slide.layout))wrap.dataset.layout=slide.layout
 if(index&&!['steps','schedule','deliver','gallery','end'].includes(slide.layout||''))el('small',wrap,'',slide.label)
 const hero=el('div',wrap,'hero')
 const title=el('h1',hero)
 if(slide.layout==='team'){
   const mark=el('img',title,'teamMark') as HTMLImageElement
   mark.src=new URL('propostas/simbolo-bow.svg',document.baseURI).href
   mark.alt='Bow Studio'
   mark.draggable=false
 }else slide.title.split('\n').forEach((line,n)=>{el('span',title,'',line).style.animationDelay=n*80+'ms'})
 if(!index){const to=el('div',hero,'recipient');el('small',to,'',slide.body);el('strong',to,'',p.company)}
 else if(slide.body)el('p',wrap,'intro',slide.body)
 if(safe(slide.image)){const img=el('img',wrap,'art') as HTMLImageElement;img.referrerPolicy='no-referrer';img.src=slide.image!;img.alt=slide.label}

 const format=slide.layout
 const phases= (format==='steps'?slide:p.slides.find(s=>s.layout==='steps'))?.items??[]
 const days=phases.map(a=>Number(a[2]))
 const total=days.length&&days.every(n=>Number.isInteger(n)&&n>0&&n<=999)?days.reduce((a,b)=>a+b,0):0
 const summary=(parent:HTMLElement)=>{
   const summary=el('div',parent,'duration')
   el('b',summary,'',String(total||phases.length))
   el('span',summary,'',total?(total===1?'dia útil':'dias úteis'):'etapas')
 }
 if(format==='schedule'&&phases.length){
   let offset=0
   const chart=el('div',wrap,'gantt')
   phases.forEach(([title],j)=>{
     const duration=total?days[j]:1, sum=total||phases.length
     const row=el('div',chart,'phase')
     const text=el('div',row)
     el('small',text,'','Etapa '+num(j+1))
     el('b',text,'',title)
     const lane=el('div',row,'lane')
     const bar=el("div",lane,"bar",total&&duration/sum>=.075?duration+(duration===1?" dia":" dias"):"")
     bar.style.marginLeft=100*offset/sum+'%'
     bar.style.width=100*duration/sum+'%'
     bar.style.animationDelay=j*55+'ms'
     if((total&&duration===Math.max(...days))||(!total&&j===0))bar.classList.add('focus')
     if(total)el('span',text,'days',duration+(duration===1?' dia':' dias'))
     offset+=duration
   })
   summary(wrap)
 }
 if(format==='idea')el('i',title,'','©')
 if(format==='extras'&&title.children.length===1){
   const parts=title.textContent!.split(' ')
   if(parts.length>1){
     const end=parts.pop()!
     title.textContent=parts.join(' ')+' '
     el('i',title,'',end)
   }
 }
 if(format==='team'||format==='gallery'){
   const team=format==='team'
   const photos=el('div',wrap,'portraits')
   slide.items.forEach(([person,role,url],j)=>{
     const figure=el('figure',photos)
     const img=el('img',figure) as HTMLImageElement
     img.draggable=false;img.alt=person;img.referrerPolicy='no-referrer'
     const file=team?['Alex','Julio','Davi'][j]:j<5?'work'+j:''
     if(safe(url)||file)img.src=safe(url)?url:new URL('propostas/'+file+'.webp',document.baseURI).href
     else img.hidden=true
     img.onerror=()=>{img.hidden=true}
     if(!team&&contact(slide.link)){
       const hit=el('a',figure,'portfolioHit') as HTMLAnchorElement
       hit.href=slide.link!;hit.target='_blank';hit.rel='noopener noreferrer'
       hit.setAttribute('aria-label',person+' · '+(slide.cta||'Portfólio'))
     }
     const caption=el('figcaption',figure,'',person)
     if(role)el('span',caption,'',role)
   })
 }else if(slide.items.length){
   const grid=el('div',wrap,'tiles')
   slide.items.forEach(([name,desc='',extra],j)=>{
     const card=el('article',grid)
     card.style.animationDelay=75+Math.min(j,12)*42+'ms'
     if(format==='steps'&&extra)el('span',card,'tag',extra+(extra==='1'?' dia':' dias'))
     if(!['method','idea'].includes(format||''))el('small',card,'',format==='extras'?'+':num(j+1))
     el('h2',card,'',name)
     if(format==='method'){
       const dots=el('div',card,'circles')
       desc.split('\n').filter(Boolean).forEach(t=>el('span',dots,'',t))
       if(extra)el('p',card,'',extra)
     }else if(desc)el('p',card,'',desc)
     if(format==='extras')el('span',card,'tag',extra||'Sob consulta')
   })
   if(format==='steps')summary(grid)
 }
 if(format==='price'){
   const count=p.slides.find(s=>s.layout==='deliver')?.items.length
   if(count||total)el('div',wrap,'recap',[count?count+' entregáveis':'',total?total+' dias úteis':''].filter(Boolean).join('    /    '))
 }
 if(format==='end'){
   const large=el('img',wrap,'signature') as HTMLImageElement
   large.src=logo;large.alt='BØW Studio'
 }
 if(contact(slide.link)){
 const link=el('a',wrap,'', (slide.cta||'Saiba mais')+' ↗') as HTMLAnchorElement
 link.href=slide.link!;link.target='_blank';link.rel='noopener noreferrer'
 }

 if(!index)el('div',wrap,'bwHint','Clique ou aperte espaço →')
 reveal(wrap,direction,changing)
 }
 window.addEventListener('keydown',e=>{
   if(e.key==='Escape')close?.()
   if(e.altKey||e.ctrlKey||e.metaKey||e.key==='Tab')return
   if(e.key===' '&&(e.target as Element)?.closest?.('button:focus-visible,a:focus-visible'))return
   if(['ArrowRight','ArrowLeft',' '].includes(e.key)){
     e.preventDefault()
     if(!e.repeat)draw(index+(e.key==='ArrowLeft'?-1:1))
   }
 },opts)
 draw(initial)
 return ()=>{events.abort();hide();cancelAnimationFrame(countFrame);incoming?.cancel();exitLayer?.remove()}
}
