import {useState,useEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import {useParams} from 'react-router-dom'
import {appUrl,isLocalMode,supabase} from '@/lib/supabase'
import {useCurrentOrg} from '@/contexts/OrgContext'
import {useAuth} from '@/contexts/AuthContext'
import {useRecords} from '@/hooks/useRecords'
import {useLookups} from '@/hooks/useLookups'
import type {Briefing} from '@/types'
import logo from '@/assets/logos/logotipo-bow.svg'
import {chapters,layouts,model,pack,unpack,prefix,slugify,present,services,safe,contact,type Proposal,type Slide} from './deck'
import './deck.css'

function Viewer({p,start=0,close}:{p:Proposal,start?:number,close?:()=>void}){
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
 const prev=document.title,overflow=document.body.style.overflow
 document.title=p.company+' · BØW Studio'
 document.body.style.overflow='hidden'
 const stop=present(ref.current!,p,logo,start,close)
 return ()=>{stop();document.body.style.overflow=overflow;document.title=prev}
 },[p,start,close])
 return close ? createPortal(<div ref={ref}/>,document.body) : <div ref={ref}/> 
}
async function read(token:string){
 const {data,error}=await supabase.rpc('get_public_briefing',{briefing_token:token})
 if(error||!data?.message?.startsWith(prefix))throw Error('Link indisponível.')
 return data.message.slice(prefix.length) as string
}
function Public(){
 const {token=''}=useParams()
 const [p,set]=useState<Proposal|null>()
 useEffect(()=>{
 let live=true
 const load=async()=>{
   if(token!=='modelo')return unpack(token.startsWith('~')?token.slice(1):await read(token))
   const demo=model()
   demo.company='Estúdio Aurora'
   demo.slides.find(s=>s.layout==='steps')?.items.forEach((a,i)=>{a[2]=String([2,4,3,3,8,4,1][i])})
   const price=demo.slides.find(s=>s.layout==='price')!
   price.label='Investimento · exemplo ilustrativo'
   price.title='R$ 5.000'
   price.items=[['À vista','R$ 5.000 no início do projeto.'],['Em duas vezes','R$ 2.500 no início e R$ 2.500 na entrega.'],['Pagamento','Pix ou transferência bancária.']]
   return demo
 }
 load().then(v=>{if(live)set(v)}).catch(()=>{if(live)set(null)})
 return ()=>{live=false}
 },[token])
 return p?<Viewer p={p}/>:<div className="p-10">{p===null?'Proposta indisponível. Confira o link com a Bow Studio.':'Abrindo proposta…'}</div>
}
type Draft={id:string,p:Proposal,row?:string}
function Editor(){
 const {orgId,can}=useCurrentOrg()
 const {user}=useAuth()
 const key='bow-drafts-'+orgId+'-'+user?.id
 const records=useRecords<Briefing>('briefings',{order:{column:'sent_at'}})
 const {clients}=useLookups()
 const rows=records.rows.filter(r=>r.message?.startsWith(prefix))
 const [drafts,setDrafts]=useState<Draft[]>(()=>JSON.parse(localStorage.getItem(key)||'[]'))
 const [edit,setEdit]=useState<Draft>()
 const [i,go]=useState(0)
 const [preview,show]=useState<number>()
 const [busy,wait]=useState(false)
 const [msg,say]=useState('')
 const allowed=can.edit('briefings')
 function open(d?:Draft){go(0);setEdit(d);say('')}
 function save(list:Draft[]){localStorage.setItem(key,JSON.stringify(list));setDrafts(list)}
 const link=(r:Briefing)=>appUrl()+'#/p/'+slugify(r.title.slice(6))+'/'+(isLocalMode?'~'+r.message!.slice(prefix.length):r.token)
 async function publish(d:Draft){
 const p=d.p
 if(!p.company.trim()||p.slides.some(s=>!s.title.trim()||!s.label.trim()||(s.image&&!safe(s.image))||(s.link&&!contact(s.link))))return say('Preencha empresa, títulos e nomes das telas. Use links HTTPS ou mailto: para contato.')
 const tab=window.open('','_blank')
 if(tab)tab.opener=null
 wait(true);say('')
 try{
 const packed=await pack(p)
 if(packed.length>150000||JSON.stringify(p).length>250000)throw Error('Proposta muito extensa. Reduza os textos.')
 const old=rows.find(r=>r.id===d.row)
 if(d.row&&!old)throw Error('A proposta original não está disponível. Recarregue a lista.')
 const fields={title:old?.title||'BØW · '+slugify(p.slug||p.company),client_name:p.company.trim(),message:prefix+packed}
 // Closed records use the workspace's existing token reader, with submissions disabled.
 const row=old?{...old,...fields}:await records.insert({...fields,closed_at:new Date().toISOString(),types:['identity'],created_by:user?.id} as Partial<Briefing>)
 if(old)await records.update(old.id,fields)
 if(!old)setEdit({...d,row:row.id})
 if(!isLocalMode&&await read(row.token)!==packed)throw Error('O servidor não confirmou o conteúdo. Verifique a proposta antes de compartilhar.')
 const url=link(row)
 save(drafts.filter(x=>x.id!==d.id))
 open()
 if(tab)tab.location.replace(url)
 else say('Proposta gerada. Clique em Abrir para visualizar.')
 }catch(e){tab?.close();say((e as Error).message)}
 finally{wait(false)}
 }
 const notice= <div role="status">{msg||records.error}</div>
 if(!edit)return <section className="bwEdit">
 <div className="bwBar"><h1>Propostas</h1><a href={appUrl()+'#/p/estudio-aurora/modelo'} target="_blank" rel="noopener noreferrer">Ver modelo ↗</a>{allowed&&<button className="hot" onClick={()=>open({id:crypto.randomUUID(),p:model()})}>＋ Criar proposta</button>}</div>
 <p>{isLocalMode?'Modo local · cada edição gera outro link. Envie a nova versão ao cliente.':'Qualquer pessoa com o link pode visualizar a versão publicada.'} Rascunhos ficam neste navegador.</p>
 {notice}
 {drafts.map(d=><div className="bwBar blockBow" key={d.id}><strong>{d.p.company||'Sem nome'} · Rascunho</strong><button onClick={()=>open(d)}>Continuar</button><button onClick={()=>{if(confirm('Excluir este rascunho?'))save(drafts.filter(x=>x!==d))}}>Excluir</button></div>)}
 {!records.loading&&!rows.length&&!drafts.length&&<div className="blockBow">Crie a primeira proposta a partir do modelo da Bow Studio.</div>}
 {rows.map(r=><div className="bwBar blockBow" key={r.id}><strong>{r.client_name}</strong>
 <a target="_blank" rel="noopener noreferrer" href={link(r)}>Abrir ↗</a>
 <button onClick={()=>navigator.clipboard.writeText(link(r)).then(()=>say('Link copiado.')).catch(()=>prompt('Copie o link',link(r)))}>Copiar link</button>
 {allowed&&<><button onClick={async()=>{try{open({id:r.id,row:r.id,p:await unpack(r.message!.slice(prefix.length))})}catch{say('Não foi possível abrir esta proposta.')}}}>Editar</button>
 <button onClick={async()=>{const p=await unpack(r.message!.slice(prefix.length));open({id:crypto.randomUUID(),p:{...p,company:'',slug:''}})}}>Duplicar</button>
 {!isLocalMode&&<button onClick={async()=>{if(confirm('Retirar do ar e salvar uma cópia local como rascunho?'))try{save([...drafts,{id:crypto.randomUUID(),p:await unpack(r.message!.slice(prefix.length))}]);await records.remove(r.id)}catch(e){say((e as Error).message)}}}>Retirar do ar</button>}</>}
 </div>)}</section>
 const p=edit.p,s=p.slides[i]
 const groups=chapters(p.slides)
 const current=groups.filter(g=>g.i<=i).at(-1)
 const change=(patch:Partial<Proposal>)=>setEdit({...edit,p:{...p,...patch}})
 const update=(patch:Partial<Slide>)=>change({slides:p.slides.map((x,j)=>j===i?{...x,...patch}:x)})
 function move(to:number){const a=[...p.slides];a.splice(i,1);a.splice(to,0,s);change({slides:a});go(to)}
 const field=(name:string,v:string|undefined,fn:(v:string)=>void,multi=false)=><label>{name}{multi?<textarea value={v||''} onChange={e=>fn(e.target.value)}/>:<input value={v||''} onChange={e=>fn(e.target.value)}/>}</label>
 return <fieldset className="bwEdit" disabled={busy}>
 <div className="bwBar"><button onClick={()=>{if(confirm('Sair sem salvar as alterações?'))open()}}>← Voltar</button>
 <button onClick={()=>{try{save([edit,...drafts.filter(x=>x.id!==edit.id)]);open()}catch{say('Sem espaço para salvar neste navegador.')}}}>Salvar rascunho</button>
 <button onClick={()=>show(0)}>Prévia</button>
 <button className="hot" disabled={!allowed} onClick={()=>publish(edit)}>{busy?'Salvando…':edit.row?'Atualizar proposta ↗':'Gerar proposta ↗'}</button></div>
 {notice}
 <div className="bwColumns"><div>
 <label>Empresa<input list="bwCompanies" value={p.company} onChange={e=>change({company:e.target.value})}/></label>
 <datalist id="bwCompanies">{clients.map(c=><option key={c.id} value={c.name}/>)}</datalist>
 {!edit.row&&field('Nome no link (opcional)',p.slug,v=>change({slug:v}))}
 <p>#/p/{slugify(p.slug||p.company)}/…</p>
 <div className="bwBar"><label>Cor<input type="color" value={p.accent} onChange={e=>change({accent:e.target.value})}/></label><button onClick={()=>change({light:!p.light})}>Tema {p.light?'claro':'escuro'}</button></div>
 <div className="bwTabs">{p.slides.map((x,j)=><button key={j} className={j===i?'hot':''} onClick={()=>go(j)}>{j+1} · {x.label}</button>)}
 <button onClick={()=>{const a=[...p.slides];a.splice(i+1,0,{label:'Nova tela',title:'',body:'',items:[]});change({slides:a});go(i+1)}}>＋ Tela após a atual</button></div>
 </div><div className="blockBow" key={i}>
 <div className="bwBar"><strong>Tela {i+1}</strong>{i>0&&<><button disabled={i===1} onClick={()=>move(i-1)}>↑</button><button disabled={i===p.slides.length-1} onClick={()=>move(i+1)}>↓</button><button onClick={()=>{if(confirm('Remover tela?')){change({slides:p.slides.filter(x=>x!==s)});go(i-1)}}}>Remover</button></>}<button onClick={()=>show(i)}>Visualizar ↗</button></div>
 {field('Nome da tela',s.label,v=>update({label:v}))}
 {field('Atalho no rodapé',s.menu??(groups.find(g=>g.i===i)?.label||''),v=>change({slides:p.slides.map((x,j)=>({...x,menu:j===i?v:groups.find(g=>g.i===j)?.label||''}))}))}
 <p>{i?'Deixe vazio para continuar no tema anterior.':'A capa inicia o primeiro tema. Sem nome, o atalho será Proposta.'} Tema atual · {current?.label}</p>
 {!!i&&<label>Formato da tela<select value={s.layout||'grid'} onChange={e=>update({layout:e.target.value})}>{layouts.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}
 <button aria-pressed={!!s.inverse} onClick={()=>update({inverse:!s.inverse})}>{s.inverse?'Usar tema principal':'Inverter cores nesta tela'}</button>
 {field('Título',s.title,v=>update({title:v}),true)}
 {field(i?'Texto':'Legenda da empresa',s.body,v=>update({body:v}),true)}
 <p>Use {'{empresa}'} para inserir o nome do cliente.</p>
 {s.layout==='schedule'&&<p>O cronograma usa os nomes e prazos da tela de etapas. Preencha todos os dias úteis para calcular o total.</p>}
 {s.items.map(([a,b,c],j)=><div className="blockBow" key={j}>
 {field('Item '+(j+1),a,v=>update({items:s.items.map((x,k)=>k===j?[v,b,...x.slice(2)]:x)}))}
 {field(s.layout==='method'?'Um círculo por linha':s.layout==='team'?'Área de atuação':'Descrição, prazo ou valor',b,v=>update({items:s.items.map((x,k)=>k===j?[a,v,...x.slice(2)]:x)}),true)}
 {['team','gallery','method','steps','extras'].includes(s.layout||'')&&field(s.layout==='steps'?'Dias úteis (opcional)':s.layout==='method'?'Texto de apoio':s.layout==='extras'?'Etiqueta':'Foto personalizada (URL HTTPS)',c,v=>update({items:s.items.map((x,k)=>k===j?[a,b,s.layout==='steps'?v.replace(/\D/g,'').slice(0,3):v]:x)}))}
 <button onClick={()=>update({items:s.items.filter((_,k)=>k!==j)})}>Remover item</button></div>)}
 <button onClick={()=>update({items:[...s.items,['','']]})}>＋ Item em branco</button>
 <select aria-label="Adicionar serviço" value="" onChange={e=>update({items:[...s.items,[...services[Number(e.target.value)]]]})}><option value="" disabled>＋ Adicionar serviço ou item</option>{services.map(([a],j)=><option key={a} value={j}>{a}</option>)}</select>
 {field('Imagem (URL HTTPS)',s.image,v=>update({image:v}))}
 {field('Texto do botão',s.cta,v=>update({cta:v}))}
 {field('Link do botão (HTTPS ou mailto:)',s.link,v=>update({link:v}))}
 </div></div>
 {preview!==undefined&&<Viewer p={p} start={preview} close={()=>show(undefined)}/>}
 </fieldset>
}
export default function Proposals({publicView=false}:{publicView?:boolean}){
 return publicView?<Public/>:<Workspace/>
}
function Workspace(){
 const {orgId}=useCurrentOrg()
 return <Editor key={orgId}/>
}
