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
 {label:'Capa',title:'Proposta\ncriativa',body:'Preparada para',items:[] as string[][]},
 {label:'Objetivo',title:'Olá, {empresa}.',body:'Queremos que quem encontre a sua marca no Instagram reconheça a mesma empresa ao visitar o site ou entrar na loja.',items:[]},
 {label:'Escopo',title:'O que vamos criar',body:'',items:services.slice(0,2).map(s=>[...s])},
 {label:'Etapas',title:'Como trabalhamos',body:'',items:[['Imersão','Conversamos com a equipe e reunimos referências do negócio.'],['Criação','Apresentamos uma direção visual aplicada a peças reais.'],['Entrega','Incorporamos os ajustes e organizamos os arquivos aprovados.']]},
 {label:'Cronograma',title:'Prazos e entregas',body:'Definimos as datas de cada entrega com vocês na reunião de início.',items:[]},
 {label:'Investimento',title:'A combinar',body:'',items:[['Pagamento','A combinar'],['Validade','A combinar']]},
 {label:'BØW Studio',title:'Mais marca.\nMenos ruído.',body:'Somos a Bow Studio, de Rio Claro, SP. Trabalhamos com design, conteúdo e campanhas para aproximar marcas de seus clientes.',items:[],link:'https://www.instagram.com/b0w.studio/',cta:'Conheça o estúdio'},
 {label:'Próximos passos',title:'Vamos começar?',body:'Para avançar, confirme o escopo com a nossa equipe. Juntos, vamos agendar a primeira conversa do projeto.',items:[],link:'mailto:bowstudiorioclaro@gmail.com',cta:'Falar com a Bow'}
 ] as Slide[]}
}
export type Slide={label:string,title:string,body:string,items:string[][],image?:string,link?:string,cta?:string}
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
 !p.slides.every(x=>Array.isArray(x.items)&&x.items.every(a=>Array.isArray(a)&&a.every(v=>typeof v==='string'))&&[x.label,x.title,x.body,x.link??'',x.cta??'',x.image??''].every(v=>typeof v==='string')))throw Error()
 return p
}

export function present(root:HTMLElement,p:Proposal,logo:string,initial=0,close?:()=>void){
 let index=initial, light=p.light, startX=0,startY=0
 const num=(i:number)=>String(i).padStart(2,'0')
 function draw(i:number){
 index=Math.max(0,Math.min(i,p.slides.length-1))
 const slide=p.slides[index]
 root.replaceChildren()
 root.className='bwDeck'+(light?' paper':'')
 root.style.setProperty('--accent',p.accent)
 function el(tag:string,parent:HTMLElement,cls='',text=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=text.replaceAll('{empresa}',()=>p.company);parent.append(e);return e
 }
 function btn(parent:HTMLElement,text:string,action:()=>void,name=text){
 const b=el('button',parent,'',text);b.setAttribute('aria-label',name);b.onclick=action;return b
 }
 el('div',root,'meter').style.width=(100*(index+1)/p.slides.length)+'%'
 const head=el('header',root)
 const mark=el('img',head) as HTMLImageElement;mark.src=logo;mark.alt='BØW Studio'
 el('span',head,'',index?p.company:'Proposta comercial')
 el('span',head,'',num(index+1)+' / '+num(p.slides.length))
 if(close)btn(head,'Fechar ×',close)
 const main=el('main',root);main.setAttribute('aria-live','polite')
 const wrap=el('div',main,index?'sheet':'sheet cover')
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
 const foot=el('footer',root)
 btn(foot,'←',()=>draw(index-1),'Anterior').toggleAttribute('disabled',!index)
 const nav=el('nav',foot)
 p.slides.forEach((s,j)=>{const b=btn(nav,s.label||num(j+1),()=>draw(j));if(index===j){b.className='on';nav.scrollLeft=b.offsetLeft-nav.offsetLeft-nav.clientWidth/2+b.offsetWidth/2}})
 btn(foot,light?'◐':'◑',()=>{light=!light;root.classList.toggle('paper',light)},'Inverter tema')
 const last=index===p.slides.length-1
 btn(foot,last?'↺':'→',()=>draw(last?0:index+1),last?'Voltar ao início':'Próximo')
 main.onclick=e=>{if(!(e.target as Element).closest('a')&&!window.getSelection()?.toString()&&!last)draw(index+1)}
 main.ontouchstart=e=>{startX=e.touches[0].clientX;startY=e.touches[0].clientY}
 main.ontouchend=e=>{const dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-startY))draw(index+(dx<0?1:-1))}
 }
 function key(e:KeyboardEvent){
 if(e.key==='Escape')close?.()
 if(e.key===' '&&(e.target as Element)?.closest?.('button,a'))return
 if(['ArrowRight','ArrowLeft',' '].includes(e.key)){e.preventDefault();draw(index+(e.key==='ArrowLeft'?-1:1))}
 }
 draw(initial);window.addEventListener('keydown',key)
 return ()=>window.removeEventListener('keydown',key)
}
