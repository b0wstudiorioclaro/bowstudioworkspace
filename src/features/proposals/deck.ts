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
 {label:'Conceito',layout:'statement',title:'De cara.',body:'Uma cor, uma fotografia ou uma frase podem fazer alguém reconhecer a {empresa} antes mesmo de ler o nome.',items:[]},
 {label:'Método',layout:'rows',title:'Nossa abordagem',body:'',items:[['Escutar','O que os clientes dizem quando indicam a marca?'],['Desenhar','Que escolhas de cor, letra e imagem traduzem essa experiência?'],['Aplicar','Como a mesma ideia funciona na vitrine e na tela do celular?']]},
 {label:'Processo',menu:'Etapas',title:'Como trabalhamos',body:'',items:[['Imersão','Conversamos com a equipe e reunimos referências do negócio.'],['Criação','Apresentamos uma direção visual aplicada a peças reais.'],['Entrega','Incorporamos os ajustes e organizamos os arquivos aprovados.']]},
 {label:'Cronograma',layout:'timeline',title:'Cronograma',body:'Definimos as datas com vocês na reunião de início.',items:[['Início','Briefing e materiais'],['Primeira apresentação','Direção visual'],['Revisão','Ajustes da equipe'],['Conclusão','Arquivos finais']]},
 {label:'Escopo',menu:'Entregáveis',layout:'rows',title:'O que vamos criar',body:'',items:services.slice(0,2).map(s=>[...s])},
 {label:'Investimento',menu:'Investimento',layout:'price',title:'A combinar',body:'',items:[['Pagamento','A combinar'],['Validade','A combinar']]},
 {label:'Serviços adicionais',title:'Outras possibilidades',body:'Podemos orçar estes serviços à parte.',items:[services[2],services[3],services[4]].map(s=>[...s])},
 {label:'Próximos passos',menu:'Fechamento',inverse:true,layout:'timeline',title:'Como começamos?',body:'',items:[['Escopo','Confirmamos juntos as entregas e os valores.'],['Materiais','Reunimos os arquivos e referências da marca.'],['Agenda','Marcamos a conversa de início.']]},
 {label:'Quem somos',inverse:true,layout:'split',title:'Mais marca.\nMenos ruído.',body:'Somos a Bow Studio, de Rio Claro, SP. Trabalhamos com design, conteúdo e campanhas para aproximar marcas de seus clientes.',items:[]},
 {label:'Portfólio',layout:'statement',title:'Na prática.',body:'Veja como aplicamos identidade visual e movimento nos projetos do estúdio.',items:[],link:'https://www.instagram.com/b0w.studio/',cta:'Ver trabalhos da Bow'},
 {label:'Contato',layout:'end',title:'Vamos começar?',body:'{empresa} × BØW Studio',items:[],link:'mailto:bowstudiorioclaro@gmail.com',cta:'Falar com a Bow'}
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
 root.addEventListener('pointermove',follow,opts)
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
 function draw(i:number){
   if(i<0||i>=p.slides.length||(main.childElementCount&&i===index))return
   const direction=i<index?-1:1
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
   main.style.setProperty('--dir',String(direction))
 const wrap=el('div',main,index?'sheet':'sheet cover')
 if(index&&layouts.some(([v])=>v===slide.layout))wrap.dataset.layout=slide.layout
 if(index)el('small',wrap,'',slide.label)
 const hero=el('div',wrap,'hero')
 const title=el('h1',hero)
 slide.title.split('\n').forEach((line,n)=>{el('span',title,'',line).style.animationDelay=n*80+'ms'})
 if(!index){const to=el('div',hero,'recipient');el('small',to,'',slide.body);el('strong',to,'',p.company)}
 else if(slide.body)el('p',wrap,'intro',slide.body)
 if(safe(slide.image)){const img=el('img',wrap,'art') as HTMLImageElement;img.referrerPolicy='no-referrer';img.src=slide.image!;img.alt=slide.label}
 if(slide.items.length){
 const grid=el('div',wrap,'tiles')
 slide.items.forEach(([name,desc],j)=>{
 const card=el('article',grid);card.style.animationDelay=100+Math.min(j,10)*65+'ms'
 el('small',card,'',num(j+1));el('h2',card,'',name);el('p',card,'',desc)
 })
 }
 if(contact(slide.link)){
 const link=el('a',wrap,'', (slide.cta||'Saiba mais')+' ↗') as HTMLAnchorElement
 link.href=slide.link!;link.target='_blank';link.rel='noopener noreferrer'
 }

 if(!index)el('div',wrap,'bwHint','Clique ou aperte espaço →')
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
 return ()=>{events.abort();hide()}
}
