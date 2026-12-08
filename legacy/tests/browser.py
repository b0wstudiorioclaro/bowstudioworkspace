"""Browser checks against a disposable fixture. No production endpoints are used."""
import json
import os
import re
import sys
from datetime import datetime, date, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse

if os.environ.get("BOW_PYTHON_DEPS"):
    sys.path.insert(0, os.environ["BOW_PYTHON_DEPS"])
from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("BOW_TEST_URL", "http://127.0.0.1:4177")
RESULTS = Path(os.environ.get("BOW_SCREENSHOTS", "artifacts/redesign"))
RESULTS.mkdir(parents=True, exist_ok=True)
NOW = date(2026, 11, 18)
TS = datetime(2026, 11, 18, 15, 0, tzinfo=timezone.utc)
WIDTHS = [1920, 1440, 1366, 1024, 768, 390, 360]
AXE = os.environ.get("BOW_AXE_PATH")

def app_context(browser, **options):
    context = browser.new_context(**options)
    context.add_init_script("""try {
        if (!localStorage.getItem('bow-cookie-consent')) localStorage.setItem('bow-cookie-consent', JSON.stringify({
            version:'2026-12-02', savedAt:'2026-12-02T00:00:00.000Z', analytics:false, marketing:false
        }));
    } catch (_) {}""")
    return context

def day(month, day_number):
    return date(2026, month, day_number).isoformat()

def due(delta):
    return (NOW + timedelta(days=delta)).isoformat()

def fixtures():
    clients = [
        {"id":61,"name":"Linha Arquitetura","clientCategory":"Projeto","status":"Ativo","service":"Website, Identidade visual","value":18500,"startDate":day(10,12),
         "project":{"name":"Identidade e site Linha","status":"Em andamento","startDate":day(10,15),"endDate":day(11,25),
                    "description":"Atualização da identidade e do site institucional.","groups":[{"id":"site","title":"Site institucional"}],
                    "team":[{"id":"designer","name":"Joana Mendes","role":"Design","partnerId":81}],"files":[{"id":"ref","name":"Referência de projeto","url":"https://example.test/referencias"}]}},
        {"id":62,"name":"Casa Vértice","clientCategory":"Serviço","status":"Ativo","service":"Social Media, Tráfego Pago","value":4200,"startDate":day(9,1)},
        {"id":63,"name":"Rumo Café","clientCategory":"Serviço","status":"Ativo","service":"Social Media, Motion","value":3200,"startDate":day(8,1)},
        {"id":64,"name":"Clínica Norte","clientCategory":"Projeto","status":"Ativo","service":"Landing page","value":6500,"startDate":day(11,4)}
    ]
    people = [{"id":81,"name":"Joana Mendes","role":"Direção de arte","skills":"Branding, UI Design"},{"id":82,"name":"Carlos Silva","role":"Mídia paga","skills":"Meta Ads, Google Ads"},{"id":83,"name":"Lia Nunes","role":"Conteúdo","skills":"Social Media, Copywriting"}]
    entries = [
        ("Revisar wireframes",61,"Website","Em andamento",2,81),
        ("Aprovar pauta de novembro",62,"Social Media","Aguardando aprovação",1,83),
        ("Editar Reel de apresentação",63,"Edição de vídeo","Aguardando material",-2,83),
        ("Revisar criativos da campanha",62,"Tráfego Pago","Pendente",3,82),
        ("Enviar propostas de logo",61,"Identidade Visual","Concluído",-3,81),
        ("Publicar carrossel Vértice",62,"Social Media","Agendado",4,83),
        ("Configurar métricas da LP",64,"Website","Em andamento",6,82),
        ("Ajustar cartela de mídia",62,"Revisão","Pausado",-1,83),
        ("Briefing da campanha de Natal",63,"Social Media","Concluído",-7,83),
        ("Aprovar a descrição dos serviços",61,"Website","Aguardando aprovação",1,81),
        ("Roteiro para vídeo institucional",64,"Edição de vídeo","Pendente",8,83)
    ]
    services = [{
        "id":101+i,"title":title,"clientId":client,"category":category,"status":status,"priority":"Alta" if i % 3 == 0 else "Normal","responsiblePartnerId":partner,
        "date":due(delta),"time":"14:00","notes":"Verificar materiais e referências antes de avançar.",
        **({"projectGroupId":"site","assigneeId":"designer"} if i in (0,4,9) else {})
    } for i,(title,client,category,status,delta,partner) in enumerate(entries)]
    services[5]["editorial"] = {"type":"Carrossel","stage":"Agendamento","copy":"Projeto de interiores","scheduledAt":due(4)+"T14:00","approval":"Aprovado"}
    incomes = [{"id":200+i,"description":name,"clientId":client,"value":value,"status":state,"due":date_,"method":"Pix"} for i,(name,client,value,state,date_) in enumerate([
        ("Identidade Linha Arquitetura",61,12500,"Recebido",day(11,3)),("Conteúdo de novembro",62,4200,"Recebido",day(11,11)),
        ("Mensalidade Rumo Café",63,3200,"Recebido",day(11,15)),("Landing page Clínica Norte",64,6500,"Pendente",day(11,23)),
        ("Etapa 2 do site Linha",61,4800,"Pendente",day(11,27)),("Parceria Casa Vértice",62,4200,"Recebido",day(10,16))])]
    expenses = [
        {"id":250,"description":"Ferramentas do estúdio","value":650,"status":"Pago","category":"Ferramentas","due":day(11,8)},
        {"id":251,"description":"Pró-labore de novembro","value":3300,"status":"Pago","category":"Pagamento Pró-labore","partnerName":"Joana Mendes","due":day(11,14)},
        {"id":252,"description":"Mídia de novembro","value":1700,"status":"Pago","category":"Tráfego Pago","clientId":62,"due":day(11,17)},
        {"id":253,"description":"Aluguel do estúdio","value":2100,"status":"Pendente","category":"Fixo","due":day(11,22)},
        {"id":254,"description":"Serviços de outubro","value":1400,"status":"Pago","category":"Operacional","due":day(10,28)}]
    return {
        "clients":clients,"partners":people,"services":services,"incomes":incomes,"expenses":expenses,
        "cashEntries":[{"id":271,"description":"Saldo inicial","type":"in","value":500,"date":day(10,1)}],
        "projects":[{"id":"lp-norte","name":"Landing page Clínica Norte","clientId":64,"category":"Landing page","status":"Em andamento","priority":"Alta","endDate":due(10),
        "ownerIds":["p-81","p-82"],"deliverables":[{"id":"ux","title":"Página de lançamento","date":due(8),"tasks":[{"id":"ux-a","title":"Validar estrutura","status":"Concluído"},{"id":"ux-b","title":"Publicar página","status":"Pendente"}]}]},
        {"id":"conteudo-rumo","name":"Campanha de fim de ano","clientId":63,"category":"Branding","status":"Planejado","priority":"Normal","endDate":due(12),"ownerIds":["p-83"]}],
        "events":[{"id":"review","title":"Reunião de escopo","clientId":61,"date":due(0),"time":"15:00"}],
        "leads":[{"id":"lead-a","company":"Linha Arquitetura","service":"Website","stage":"Contrato fechado","ownerId":"p-81","value":12000},
                 {"id":"lead-b","company":"Estúdio Horizonte","service":"Identidade visual","stage":"Proposta enviada","nextContact":due(3),"ownerId":"p-83","value":7200},
                 {"id":"lead-c","company":"Arco Paisagismo","service":"Landing page","stage":"Diagnóstico","nextContact":due(5),"ownerId":"p-82","value":6800}],
        "campaigns":[{"id":"ad-a","name":"Geração de leads","clientId":62,"platform":"Meta Ads","investment":1700,"budget":3000,"clicks":822,"impressions":38000,"leads":64,"conversions":12,"startDate":day(11,1),"endDate":day(11,15),"status":"Ativo"},
                     {"id":"ad-b","name":"Pesquisa institucional","clientId":64,"platform":"Google Ads","investment":920,"budget":1500,"clicks":450,"impressions":12500,"leads":37,"conversions":9,"startDate":day(11,5),"endDate":day(11,18),"status":"Ativo"}],
        "activity":[{"id":"a1","text":"Revisou wireframes","time":"2026-11-18T11:10:00.000Z","actor":"Joana Mendes","target":"demand-open","targetId":101},
                    {"id":"a2","text":"Agendou conteúdo da Casa Vértice","time":"2026-11-17T19:45:00.000Z","actor":"Lia Nunes","target":"social-open","targetId":106}]
    }

def main_view(page, name):
    page.locator("#appShell").wait_for(state="visible")
    expect(page.locator("h1#pageTitle")).to_have_text(name)

def act(page, action, value=None):
    button = page.locator(f'[data-act="{action}"]:visible')
    if value is not None:
        button = button.and_(page.locator(f'[data-value="{value}"]'))
    button.first.click()

def nav(page, name):
    page.locator(f'#sidebar [data-value="{name}"]').click()

def go(page, name):
    target = f"{BASE}/?local=1#{name}"
    if page.url.split("#")[0] == target.split("#")[0]:
        page.evaluate("hash => { location.hash = hash; }", name)
        page.wait_for_function("hash => [BowApp.route.view, BowApp.route.id, BowApp.route.tab].filter(Boolean).join('/') === hash", arg=name)
    else:
        page.goto(target, wait_until="networkidle")

def fixture_import(page):
    go(page, "settings")
    main_view(page,"Configurações")
    act(page,"backup-import")
    form = page.locator("#recordDialog")
    form.locator("input[type=file]").set_input_files({"name":"fixture.json","mimeType":"application/json","buffer":json.dumps(fixtures()).encode()})
    form.get_by_role("button",name="Validar backup").click()
    page.locator("#confirmDialog").get_by_role("button",name="Migrar").click()
    expect(page.locator("#toast")).to_have_text("Dados migrados.")
    expect(form).not_to_be_visible()

def shot(page, name):
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(RESULTS / f"{name}.png"), animations="disabled")

def check_width(page):
    overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
    assert overflow <= 1, f"{page.url}: horizontal overflow {overflow}px at {page.viewport_size}"

def check_axe(page, name):
    if not AXE:
        return
    if not page.evaluate("Boolean(window.axe)"):
        page.evaluate(Path(AXE).read_text(encoding="utf-8"))
    # Native dialogs isolate the underlying page while open.
    results = page.evaluate("""async () => (await axe.run(document, { runOnly:{ type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] }})).violations.map(v=>({rule:v.id,nodes:v.nodes.map(n=>[n.target,n.failureSummary])}))""")
    assert not results, f"{name}: {results}"

def snapshots(page):
    go(page,"dashboard")
    main_view(page,"Visão geral")
    expect(page.locator("#toast")).to_be_empty(timeout=6000)
    for width in (2560, *WIDTHS):
        page.set_viewport_size({"width":width,"height":1000 if width >= 1024 else 900})
        check_width(page)
        assert page.locator("#appShell").evaluate("""shell => {
            const {left, top, right, height} = shell.getBoundingClientRect();
            const view = shell.querySelector('#view').getBoundingClientRect();
            return left === 0 && top === 0 && right === document.documentElement.clientWidth &&
                height >= document.documentElement.clientHeight && view.right === right;
        }""")
        shot(page,f"visao-geral-{width}")
        height = page.locator("#topbar").evaluate("bar => bar.getBoundingClientRect().height")
        assert height <= 150, f"Cabeçalho com {height}px de altura em {width}px"
        expect(page.locator("#topbar").get_by_role("button",name="Buscar no workspace")).to_be_visible()
    page.set_viewport_size({"width":1440,"height":1000})
    check_axe(page,"Visão geral")
    for key,title in [
        ("clients","Clientes"),("projects","Projetos"),("projects/legacy-61/tasks","Identidade e site Linha"),("services","Demandas"),
        ("calendar","Calendário"),("finance","Visão financeira"),("cash","Caixa e extrato"),("receivables","Contas a receber"),
        ("expenses","Despesas"),("partners","Pró-labore"),("social","Social Media"),("traffic","Tráfego Pago"),("crm","CRM Comercial"),("team","Equipe"),("reports","Relatórios"),
    ]:
        go(page,key)
        main_view(page,title)
        check_width(page)
        if key in ("services","projects/legacy-61/tasks","calendar","finance","traffic","crm","team"):
            check_axe(page,title)
        shot(page,key.replace("/","-"))
    for slug in ["clients", "projects/legacy-61/tasks", "services", "calendar", "finance", "traffic"]:
        page.set_viewport_size({"width":390,"height":844})
        go(page,slug)
        check_width(page)
        shot(page,slug.replace("/","-")+"-390")
    go(page,"dashboard")
    act(page,"mobile-nav")
    expect(page.locator("#sidebar")).to_have_class(re.compile("is-open"))
    nav(page,"projects")
    main_view(page,"Projetos")
    expect(page.locator("#sidebar")).not_to_have_class(re.compile("is-open"))
    page.set_viewport_size({"width":1440,"height":1000})

def demand_flows(page):
    go(page,"services")
    for width in WIDTHS:
        page.set_viewport_size({"width":width,"height":900})
        check_width(page)
        status = page.locator('select[data-status="101"]')
        status.evaluate("select => select.scrollIntoView({block:'center', inline:'center'})")
        assert status.evaluate("""select => {
            const {left, right, top, bottom} = select.parentElement.getBoundingClientRect();
            return [[(left + right) / 2, top + 1], [left + 12, (top + bottom) / 2], [right - 8, (top + bottom) / 2]]
                .every(([x, y]) => document.elementFromPoint(x, y) === select);
        }"""), f"Controle de status encoberto na largura {width}px"
        shot(page, f"demandas-status-{width}")
    page.set_viewport_size({"width":1440,"height":1000})
    status = page.locator('select[data-status="101"]')
    status.focus()
    status.evaluate("select => window.statusBeforeChange = select")
    page.keyboard.press("c")
    expect(page.locator("#toast")).to_contain_text("Status alterado")
    expect(status).to_have_value("Concluído")
    expect(status).to_be_focused()
    assert status.evaluate("select => select === window.statusBeforeChange")
    page.reload(wait_until="networkidle")
    main_view(page,"Demandas")
    expect(page.locator('select[data-status="101"]')).to_have_value("Concluído")
    expect(page.locator('tr').filter(has_text="Editar Reel de apresentação")).to_contain_text("Atrasado")
    checkbox = page.locator('[data-select-demand="103"]')
    checkbox.focus()
    before = checkbox.bounding_box()["y"]
    page.keyboard.press("Space")
    expect(checkbox).to_be_checked()
    expect(checkbox).to_be_focused()
    after = checkbox.bounding_box()["y"]
    assert abs(after - before) <= page.locator(".bulk-toolbar").bounding_box()["height"] + 16
    page.locator('[data-select-demand="104"]').check()
    page.locator('#bulkDemandStatus').select_option("Em andamento")
    act(page,"demand-bulk")
    expect(page.locator("#toast")).to_have_text("2 demandas atualizadas.")
    expect(page.locator('select[data-status="103"]')).to_have_value("Em andamento")
    expect(page.locator('select[data-status="104"]')).to_have_value("Em andamento")
    act(page,"demand-mode","board")
    source = page.locator('[data-drag-demand="103"]')
    lane = page.locator('[data-drop-status="Agendado"]')
    source.drag_to(lane,source_position={"x":16,"y":9},target_position={"x":36,"y":42})
    expect(lane.locator('[data-drag-demand="103"]')).to_be_visible()
    shot(page,"demandas-kanban")
    act(page,"demand-mode","list")
    page.get_by_role("button",name="Revisar wireframes Website").click()
    dialog=page.locator("#recordDialog")
    expect(dialog).to_contain_text("Em andamento → Concluído")
    act(page,"demand-check-add")
    dialog.get_by_label("Item",exact=True).fill("Confirmar escopo")
    dialog.get_by_role("button",name="Salvar",exact=True).click()
    dialog.get_by_label("Confirmar escopo").check()
    expect(dialog.get_by_label("Confirmar escopo")).to_be_checked()
    act(page,"demand-comment")
    dialog.get_by_label("Comentário",exact=True).fill("Comentário verificado")
    dialog.get_by_role("button",name="Salvar",exact=True).click()
    expect(dialog).to_contain_text("Comentário verificado")
    confirm = page.locator("#confirmDialog")
    dialog.get_by_role("button",name="Excluir demanda",exact=True).click()
    expect(confirm).to_contain_text("Revisar wireframes")
    confirm.get_by_role("button",name="Cancelar",exact=True).click()
    expect(dialog).to_contain_text("Comentário verificado")
    page.keyboard.press("Escape")
    page.locator('#view [data-act="demand-delete"][data-id="101"]').click()
    confirm.get_by_role("button",name="Excluir",exact=True).click()
    expect(dialog).not_to_be_visible()
    expect(page.locator('#view select[data-status="101"]')).to_have_count(0)
    assert page.evaluate("BowDomain.find(db.services,101) == null")
    assert page.evaluate("!db.activity.some(item => item.target === 'demand-open' && item.targetId === 101)")
    page.reload(wait_until="networkidle")
    main_view(page,"Demandas")
    expect(page.locator('#view select[data-status="101"]')).to_have_count(0)
    nav(page,"settings")
    expect(page.get_by_role("heading",name="Registros anteriores")).to_have_count(0)
    page.keyboard.press("Control+k")
    search=page.locator("#searchDialog")
    search.get_by_role("searchbox").fill("Linha Arquitetura")
    expect(search.get_by_role("button").filter(has_text="Linha Arquitetura").first).to_be_visible()
    search.get_by_role("searchbox").press("Enter")
    main_view(page,"Linha Arquitetura")

def collapsible_flows(page):
    go(page,"services")
    pending = page.get_by_role("region",name="Pendentes",exact=True)
    toggle = pending.get_by_role("button",name=re.compile(r"^Pendentes · \d+$"))
    expect(toggle).to_have_attribute("aria-expanded","true")
    content = page.locator("#" + toggle.get_attribute("aria-controls"))
    checkbox = pending.locator('[data-select-demand="101"]')
    checkbox.check()
    toggle.focus()
    page.keyboard.press("Enter")
    expect(toggle).to_have_attribute("aria-expanded","false")
    expect(toggle).to_be_focused()
    expect(content).to_have_attribute("inert","")
    expect(page.locator(".bulk-toolbar")).to_contain_text("1 selecionada")
    assert checkbox.is_checked()
    page.get_by_role("button",name="Recolher tudo").click()
    assert page.locator('[data-demand-results] [aria-expanded="true"]').count() == 0
    page.get_by_role("button",name="Expandir tudo").click()
    expect(toggle).to_have_attribute("aria-expanded","true")
    expect(checkbox).to_be_checked()
    page.get_by_role("button",name="Limpar seleção").click()
    toggle.click()
    page.reload(wait_until="networkidle")
    expect(toggle).to_have_attribute("aria-expanded","false")
    for width in WIDTHS:
        page.set_viewport_size({"width":width,"height":900})
        check_width(page)
        shot(page,f"demandas-blocos-{width}")
    check_axe(page,"Demandas recolhidas")
    toggle.click()
    act(page,"demand-mode","board")
    lane = page.locator('[data-drop-status="Em andamento"]')
    lane_toggle = lane.get_by_role("button",name=re.compile(r"^Em andamento · \d+$"))
    open_width = lane.bounding_box()["width"]
    lane_toggle.click()
    expect(lane_toggle).to_have_attribute("aria-expanded","false")
    expect(lane).to_have_css("width","52px")
    assert lane.bounding_box()["width"] < open_width / 2
    assert lane.locator(".badge").evaluate("element => getComputedStyle(element).writingMode") == "vertical-rl"
    shot(page,"demandas-kanban-coluna-recolhida")
    page.reload(wait_until="networkidle")
    expect(lane_toggle).to_have_attribute("aria-expanded","false")
    lane_toggle.click()
    act(page,"demand-mode","list")
    for route, name in [("projects","Projetos ativos"),("clients","Clientes ativos")]:
        go(page,route)
        section = page.get_by_role("region",name=name,exact=True)
        section_toggle = section.get_by_role("button",name=re.compile(rf"^{name} · \d+$"))
        section_toggle.click()
        page.reload(wait_until="networkidle")
        expect(section_toggle).to_have_attribute("aria-expanded","false")
        shot(page,f"{route}-bloco-recolhido")
        section_toggle.click()
    page.set_viewport_size({"width":1440,"height":1000})
    print("Recolhimento individual e em conjunto, contagens, seleção, teclado e preferências passaram.")

def feature_flows(page):
    dialog=page.locator("#recordDialog")
    go(page,"projects/lp-norte/tasks")
    expect(page.locator(".project-summary progress")).to_have_attribute("value","50")
    page.get_by_label("Publicar página").check()
    expect(page.locator(".project-summary progress")).to_have_attribute("value","100")
    act(page,"project-part-edit","subtask/ux/ux-b")
    dialog.get_by_label("Título",exact=True).fill("Conferir domínio")
    dialog.get_by_role("button",name="Salvar",exact=True).click()
    expect(page.locator(".project-summary progress")).to_have_attribute("value","50")
    page.get_by_label("Conferir domínio").check()
    expect(page.locator(".project-summary progress")).to_have_attribute("value","100")
    go(page,"receivables")
    page.locator("tr").filter(has_text="Landing page Clínica Norte").get_by_role("button",name="Receber",exact=True).click()
    expect(page.locator("#toast")).to_contain_text("Lançamento confirmado")
    nav(page,"cash")
    expect(page.get_by_text("R$ 24.050,00",exact=True).first).to_be_visible()
    page.locator("tr").filter(has_text="Landing page Clínica Norte").get_by_role("button",name="Estornar",exact=True).click()
    page.locator("#confirmDialog").get_by_role("button",name="Estornar",exact=True).click()
    nav(page,"cash")
    expect(page.get_by_text("R$ 17.550,00",exact=True).first).to_be_visible()
    with page.expect_download() as transfer:
        act(page,"cash-export")
    assert transfer.value.suggested_filename.endswith(".csv")
    go(page,"calendar")
    act(page,"calendar-mode","week")
    act(page,"calendar-mode","day")
    act(page,"calendar-create",due(0))
    act(page,"meeting-new",due(0))
    dialog.get_by_label("Título",exact=True).fill("Revisão de sprint")
    dialog.get_by_label("Horário",exact=True).fill("16:00")
    dialog.get_by_role("button",name="Salvar",exact=True).click()
    expect(page.get_by_role("button",name="16:00 Revisão de sprint")).to_be_visible()
    go(page,"crm")
    page.locator('[data-act="lead-open"][data-id="lead-a"]').click()
    act(page,"lead-convert")
    dialog.get_by_label("Nome do projeto").fill("Website")
    dialog.get_by_role("button",name="Converter",exact=True).click()
    expect(dialog.get_by_role("button",name="Abrir cliente")).to_be_visible()
    assert page.evaluate("db.clients.filter(c => c.name === 'Linha Arquitetura').length") == 1
    assert page.evaluate("db.projects.filter(p => p.name === 'Website').length") == 1
    page.keyboard.press("Escape")

    go(page,"social")
    act(page,"social-mode","list")
    page.get_by_role("button",name="Publicar carrossel Vértice",exact=True).click()
    expect(dialog).to_contain_text("Agendamento")
    assert page.evaluate("db.services.find(r=>r.id===106).editorial.publishedAt") is None
    act(page,"social-publish")
    dialog.get_by_label("Data e hora da publicação").fill(due(0)+"T13:30")
    dialog.get_by_role("button",name="Salvar",exact=True).click()
    expect(dialog).to_contain_text("Publicação")
    page.keyboard.press("Escape")
    act(page,"social-pdf")
    expect(dialog.get_by_role("heading",name="Exportar cronograma editorial")).to_be_visible()
    dialog.locator('select[name="clientId"]').select_option("62")
    dialog.get_by_role("button",name="Abrir PDF",exact=True).click()
    schedule=page.locator("#schedulePdfBackdrop")
    expect(schedule).to_be_visible()
    with page.expect_download() as transfer:
        schedule.get_by_role("button",name=re.compile("Baixar PDF")).click()
    assert Path(transfer.value.path()).read_bytes().startswith(b"%PDF")
    act(page,"schedule-close")

    go(page,"receivables")
    act(page,"invoice-new")
    note = page.locator("#invoiceModalBackdrop")
    expect(note).to_be_visible()
    note.get_by_label("Cliente / Empresa").fill("Casa Vértice")
    note.get_by_label("Valor Total (R$)").fill("365")
    note.locator("#invServiceScope").fill("Checklist mensal")
    with page.expect_download() as transfer:
        note.get_by_role("button",name=re.compile("Baixar PDF")).click()
    invoice_bytes = Path(transfer.value.path()).read_bytes()
    assert invoice_bytes.startswith(b"%PDF") and b"/Subtype /Image" in invoice_bytes
    pending = page.evaluate("db.incomes.filter(row=>row.invoiceRef && row.status==='Pendente').length")
    assert pending == 1
    with page.expect_download() as transfer:
        note.get_by_role("button",name=re.compile("Baixar PDF")).click()
    assert page.evaluate("db.incomes.filter(row=>row.invoiceRef).length") == 1
    act(page,"invoice-close")

    go(page,"clients/62/contracts")
    act(page,"client-edit")
    dialog.locator('input[name="contract"]').set_input_files({"name":"Contrato de validação.pdf","mimeType":"application/pdf","buffer":invoice_bytes})
    dialog.get_by_role("button",name="Salvar",exact=True).click()
    expect(page.get_by_text("Contrato de validação.pdf",exact=True)).to_be_visible()
    act(page,"contract-open")
    expect(page.locator("#viewContractBody iframe")).to_be_visible()
    act(page,"contract-close")

    go(page,"social")
    act(page,"social-new")
    dialog.get_by_label("Título",exact=True).fill("Conteúdo em planejamento")
    dialog.get_by_label("Legenda",exact=True).fill("Legenda revisada")
    dialog.get_by_role("button",name="Salvar",exact=True).click()
    expect(page.get_by_role("button",name="Conteúdo em planejamento",exact=True)).to_be_visible()

    go(page,"clients/62/demands")
    act(page,"schedule-tools")
    dialog.locator('textarea[name="schedule"]').fill("19/11 - Stories às 12h e às 18h")
    dialog.get_by_role("button",name="Importar demandas").click()
    expect(page.locator("#toast")).to_have_text("2 demandas importadas.")
    imported = page.evaluate("db.services.filter(row=>row.contentType==='Stories' && row.clientId===62).map(row=>row.time).sort()")
    assert imported == ["12:00", "18:00"]

    go(page,"traffic")
    expect(page.get_by_text("Cadastro manual",exact=False).first).to_be_visible()
    expect(page.get_by_text("R$ 26,56",exact=True)).to_be_visible()
    print("Fluxos de projeto, calendário, CRM, publicação, PDF, pagamentos e tráfego passaram.")

def offline_preview(page, context):
    go(page,"dashboard")
    page.wait_for_function("() => navigator.serviceWorker.controller !== null")
    cached = page.evaluate("async () => (await caches.keys()).some(name => name.startsWith('bow-studio-pwa-workspace'))")
    assert cached
    context.set_offline(True)
    try:
        page.reload(wait_until="load")
        main_view(page,"Visão geral")
        assert page.evaluate("db.clients.length") == 4
    finally:
        context.set_offline(False)

def record_management_flows(page):
    page.evaluate("""() => BowApp.save(data => {
        BowDomain.find(data.clients,64).status = 'Encerrado';
        BowDomain.find(data.clients,63).status = 'Pausado';
        BowDomain.find(data.projects,'conteudo-rumo').status = 'Concluído';
        data.projects.push({id:'cancelado',name:'Projeto cancelado',status:'Cancelado',clientId:61});
        data.services.push(
          {id:190,title:'Validação sem prazo',status:'Pendente'},
          {id:191,title:'Validação à tarde',status:'Pendente',date:'2026-11-19',time:'14:00'},
          {id:192,title:'Validação de manhã',status:'Pendente',date:'2026-11-19',time:'08:00'},
          {id:193,title:'Validação anterior',status:'Em andamento',date:'2026-11-18',projectId:'lp-norte',deliverableId:'ux',clientId:64},
          {id:194,title:'Validação do material',status:'Aguardando material',date:'2026-11-19'},
          {id:195,title:'Validação da entrega',status:'Concluído',date:'2026-11-17'},
          {id:196,title:'Validação cancelada',status:'Cancelado',date:'2026-11-17'}
        );
        data.templates.push({id:'anterior',name:'Modelo anterior',kind:'demand',archivedAt:'2026-10-01'});
    }, { quiet:true })""")

    go(page,"clients")
    clients_open = page.get_by_role("region",name="Clientes ativos",exact=True)
    clients_closed = page.get_by_role("region",name="Clientes encerrados",exact=True)
    for mode in ("cards","list"):
        act(page,"client-mode",mode)
        assert clients_open.bounding_box()["y"] < clients_closed.bounding_box()["y"]
        expect(clients_open.locator('[data-id="63"]').first).to_be_visible()
        expect(clients_open.locator('[data-id="64"]')).to_have_count(0)
        expect(clients_closed.locator('[data-id="64"]').first).to_be_visible()
    act(page,"client-mode","cards")
    shot(page,"clientes-por-status")

    go(page,"projects")
    projects_open = page.get_by_role("region",name="Projetos ativos",exact=True)
    projects_closed = page.get_by_role("region",name="Projetos encerrados",exact=True)
    for mode in ("cards","list","board"):
        act(page,"project-mode",mode)
        assert projects_open.bounding_box()["y"] < projects_closed.bounding_box()["y"]
        expect(projects_open.locator('[data-id="lp-norte"]')).to_be_visible()
        expect(projects_open.locator('[data-id="conteudo-rumo"]')).to_have_count(0)
        expect(projects_closed.locator('[data-id="conteudo-rumo"]')).to_be_visible()
        expect(projects_closed.locator('[data-id="cancelado"]')).to_be_visible()
    act(page,"project-mode","cards")
    shot(page,"projetos-por-status")

    go(page,"services")
    act(page,"demand-mode","list")
    page.get_by_label("Buscar demanda").fill("Validação")
    pending = page.get_by_role("region",name="Pendentes",exact=True)
    material = page.get_by_role("region",name="Esperando material",exact=True)
    done = page.get_by_role("region",name="Concluídas",exact=True)
    links = '[data-act="demand-open"]'
    assert pending.locator(links).evaluate_all("nodes => nodes.map(node => node.dataset.id)") == ["193","192","191","190"]
    expect(material.locator(links)).to_have_attribute("data-id","194")
    expect(done.locator(links)).to_have_attribute("data-id","195")
    assert pending.bounding_box()["y"] < material.bounding_box()["y"] < done.bounding_box()["y"]
    shot(page,"demandas-por-status")
    page.locator('#view select[data-demand-filter="status"]').select_option("Cancelado")
    expect(page.get_by_role("region",name="Canceladas").locator(links)).to_have_attribute("data-id","196")
    act(page,"demand-reset")

    go(page,"projects/lp-norte/deliverables")
    act(page,"project-part-edit","deliverable/ux")
    dialog = page.locator("#recordDialog")
    confirm = page.locator("#confirmDialog")
    dialog.get_by_label("Título",exact=True).fill("")
    dialog.get_by_role("button",name="Excluir entregável",exact=True).click()
    expect(confirm).to_contain_text("Página de lançamento")
    confirm.get_by_role("button",name="Excluir",exact=True).click()
    expect(dialog).not_to_be_visible()
    expect(page.get_by_text("Página de lançamento",exact=True)).to_have_count(0)
    assert page.evaluate("BowDomain.find(db.services,193).projectId === 'lp-norte' && !BowDomain.find(db.services,193).deliverableId")

    go(page,"clients/64")
    incomes_count = page.evaluate("db.incomes.length")
    act(page,"client-delete")
    confirm.get_by_role("button",name="Excluir",exact=True).click()
    main_view(page,"Clientes")
    assert page.evaluate("!BowDomain.find(db.clients,64) && !BowDomain.find(db.projects,'lp-norte').clientId")
    assert page.evaluate("db.incomes.length") == incomes_count
    assert not page.evaluate("db.incomes.some(item => String(item.clientId) === '64')")

    go(page,"settings")
    act(page,"previous-open")
    expect(dialog).to_contain_text("Modelo anterior")
    act(page,"previous-restore","templates")
    expect(page.locator("#toast")).to_have_text("Registro restaurado.")
    page.keyboard.press("Escape")
    expect(page.get_by_role("heading",name="Registros anteriores")).to_have_count(0)
    act(page,"template-delete")
    confirm.get_by_role("button",name="Excluir",exact=True).click()
    expect(page.get_by_text("Modelo anterior",exact=True)).to_have_count(0)

    page.clock.set_fixed_time(datetime(2026,12,2,15,0,tzinfo=timezone.utc))
    go(page,"dashboard")
    performance = page.locator(".chart-panel").filter(has=page.get_by_role("heading",name="Desempenho financeiro"))
    month = performance.get_by_label("Período",exact=True)
    expect(month).to_have_value("2026-11")
    expect(performance.locator(".chart-plot svg path.chart-line[d*=' C']")).to_have_count(2)
    expect(performance).to_contain_text("novembro de 2026")
    shot(page,"desempenho-financeiro")
    month.fill("2026-12")
    expect(performance.get_by_text("Sem movimentações no período.",exact=True)).to_be_visible()
    month.fill("2026-10")
    expect(performance.locator(".chart-plot svg path.chart-line[d*=' C']")).to_have_count(2)
    print("Exclusões, vínculos, grupos, ordem cronológica e troca de período do gráfico passaram.")

def build_cloud_snapshot():
    """Encode the same internal data boxes using the production domain module."""
    import subprocess
    code = "const fs=require('node:fs'),D=require('./app/domain.js'); const data=D.encode(D.migrateLegacy(JSON.parse(fs.readFileSync(0,'utf8')))); data.operations.revision='0'; data.finance.revision='0'; console.log(JSON.stringify(data));"
    return json.loads(subprocess.check_output(["node","-e",code],input=json.dumps(fixtures()).encode(),encoding=None))

class Cloud:
    def __init__(self):
        self.root = {"bow_studio_v8":{"members":{"test":{"name":"Admin de teste","role":"admin"},"ops":{"name":"Operações Teste","role":"operations"}},
                                     "data":build_cloud_snapshot(),"accessRequests":{}}}
        self.version = 0
        self.failure = False
        self.stale_once = False
        self.attempts = 0
        self.confirmed_email = False
        self.verification_messages = 0
        self.google_enabled = False
        self.agents_enabled = False
        self.google_credential = "fixture-google"
        self.google_links = 0
        self.password_resets = []

    def get(self,path):
        found = self.root
        for step in path:
            if not isinstance(found,dict):
                return None
            found = found.get(step)
        return found

    def handle(self, route):
        request = route.request
        url = urlparse(request.url)
        json_headers = {"access-control-allow-origin":"*","access-control-expose-headers":"ETag","access-control-allow-headers":"*, Authorization","access-control-allow-methods":"GET,POST,PUT,OPTIONS"}
        def done(data,status=200):
            return route.fulfill(status=status,json=data,headers={**json_headers,"ETag":str(self.version)})
        if url.netloc == urlparse(BASE).netloc:
            if url.path.endswith("firebase-config.json"):
                return done({"databaseURL":"https://bow-fixture.firebaseio.com","apiKey":"test-web-key",
                             "googleClientId":"fixture.apps.googleusercontent.com" if self.google_enabled else "",
                             "agentsEndpoint":"https://us-central1-bow-studio-eebe2.cloudfunctions.net/bowAgents" if self.agents_enabled else ""})
            return route.continue_()
        if url.netloc == "us-central1-bow-studio-eebe2.cloudfunctions.net":
            import subprocess
            assert self.agents_enabled and url.path == "/bowAgents"
            if request.method == "OPTIONS":
                return done(None)
            request_data = {"tree":self.root["bow_studio_v8"],"authorization":request.headers.get("authorization"),"body":request.post_data_json}
            result = json.loads(subprocess.check_output(["node","tests/agents-fixture.cjs"],input=json.dumps(request_data).encode("utf-8")))
            return done(result["data"],result["status"])
        if url.netloc == "accounts.google.com" and url.path == "/gsi/client":
            assert self.google_enabled
            return route.fulfill(content_type="text/javascript",body=f"""
                let settings;
                window.google = {{ accounts: {{ id: {{
                    initialize(config) {{ settings = config; }},
                    renderButton(host, config) {{
                        const button = document.createElement('button');
                        button.type = 'button';
                        button.textContent = config.text === 'continue_with' ? 'Continuar com Google' : 'Google';
                        button.onclick = () => settings.callback({{ credential: {json.dumps(self.google_credential)} }});
                        host.append(button);
                    }}
                }} }} }};
            """)
        if request.method == "OPTIONS":
            return done(None)
        if url.netloc == "identitytoolkit.googleapis.com":
            method = url.path.rsplit(":",1)[-1]
            if method == "sendOobCode":
                if request.post_data_json["requestType"] == "PASSWORD_RESET":
                    self.password_resets.append(request.post_data_json["email"])
                    if self.password_resets[-1] == "naocadastrado@fixture.test":
                        return done({"error":{"message":"EMAIL_NOT_FOUND"}},400)
                    return done({"email":self.password_resets[-1]})
                assert request.post_data_json == {"requestType":"VERIFY_EMAIL","idToken":"fixture-applicant"}
                self.verification_messages += 1
                return done({"email":"nova@fixture.test"})
            if method == "signInWithIdp":
                body = request.post_data_json
                fields = parse_qs(body["postBody"])
                assert fields["providerId"] == ["google.com"]
                assert body["returnSecureToken"] and body["returnIdpCredential"]
                if fields["id_token"] == ["fixture-link"]:
                    if not body.get("idToken"):
                        return done({"needConfirmation":True,"email":"admin@fixture.test"})
                    assert body["idToken"] == "fixture-test"
                    self.google_links += 1
                    uid, email = "test", "admin@fixture.test"
                else:
                    assert fields["id_token"] == ["fixture-google"]
                    uid, email = "google", "google@fixture.test"
                return done({"localId":uid,"idToken":"fixture-"+uid,"refreshToken":"fixture-"+uid,"expiresIn":"3600",
                             "email":email,"emailVerified":True,"displayName":"Pessoa Google"})
            if method == "lookup":
                return done({"users":[{"emailVerified":self.confirmed_email}]})
            email = request.post_data_json["email"]
            uid = {"nova@fixture.test":"applicant","ops@fixture.test":"ops"}.get(email,"test")
            return done({"localId":uid,"idToken":"fixture-"+uid,"refreshToken":"fixture-"+uid,"expiresIn":"3600","email":email})
        if url.netloc == "securetoken.googleapis.com":
            uid = parse_qs(request.post_data)["refresh_token"][0].removeprefix("fixture-")
            return done({"user_id":uid,"id_token":"fixture-"+uid,"refresh_token":"fixture-"+uid,"expires_in":"3600"})
        if url.netloc != "bow-fixture.firebaseio.com":
            return route.abort()
        path = url.path.removesuffix(".json").strip("/").split("/")
        uid = parse_qs(url.query)["auth"][0].removeprefix("fixture-")
        member = self.get(["bow_studio_v8","members",uid]) or {}
        if "data" in path and (not member.get("role") or member["role"] == "operations" and (len(path)==2 or "finance" in path)):
            return done({"error":"Permission denied"},403)
        if request.method == "GET":
            return done(self.get(path))
        assert request.method == "PUT"
        self.attempts += 1
        if self.failure:
            self.failure = False
            return done({"error":"Indisponível para validação"},503)
        if self.stale_once:
            self.stale_once = False
            self.version += 1
            self.root["bow_studio_v8"]["data"]["operations"]["services"]["r_101"]["title"] = "Wireframes revisados em outro dispositivo"
            return done(self.get(path),412)
        if request.headers.get("if-match") != str(self.version):
            return done(self.get(path),412)
        subject=self.root
        for part in path[:-1]:
            subject=subject.setdefault(part,{})
        subject[path[-1]]=request.post_data_json
        self.version+=1
        return done(subject[path[-1]])

def cloud_flows(browser):
    fake = Cloud()
    def open_session(email, touch=False):
        context=app_context(browser, viewport={"width":390 if touch else 1440,"height":1000},has_touch=touch,timezone_id="America/Sao_Paulo",service_workers="block",reduced_motion="reduce")
        context.route("**/*",fake.handle)
        page=context.new_page()
        page.clock.set_fixed_time(TS)
        page.goto(f"{BASE}/#services",wait_until="networkidle")
        expect(page.locator("#appShell")).not_to_be_visible()
        login = page.locator("#loginForm")
        login.locator('input[name="email"]').fill(email)
        login.get_by_label("Senha",exact=True).fill("fixture-password")
        page.get_by_role("button",name="Entrar",exact=True).click()
        main_view(page,"Demandas")
        return context,page

    first,page=open_session("admin@fixture.test")
    second,mirror=open_session("admin@fixture.test")
    fake.failure=True
    status = page.locator('select[data-status="101"]')
    status.focus()
    status.evaluate("select => window.statusBeforeRollback = select")
    status.select_option("Concluído")
    expect(page.locator('#toast')).to_contain_text("Não foi possível confirmar")
    expect(status).to_have_value("Em andamento")
    expect(status).to_be_focused()
    assert status.evaluate("select => select === window.statusBeforeRollback")
    assert fake.get(["bow_studio_v8","data","operations","services","r_101","status"]) == "Em andamento"
    mirror_status = mirror.locator('select[data-status="101"]')
    mirror_status.scroll_into_view_if_needed()
    mirror_status.evaluate("select => window.statusOpenBeforePoll = select")
    mirror_status.click(position={"x":8,"y":8})
    expect(mirror.locator('select[data-status="101"]:open')).to_have_count(1)
    fake.stale_once=True
    page.locator('select[data-status="101"]').select_option("Concluído")
    expect(page.locator('#toast')).to_contain_text("Status alterado")
    expect(page.locator('[data-act="demand-open"][data-id="101"]')).to_contain_text("Wireframes revisados em outro dispositivo")
    assert fake.get(["bow_studio_v8","data","operations","services","r_101","title"]) == "Wireframes revisados em outro dispositivo"
    mirror.wait_for_timeout(6200)
    expect(mirror.locator('select[data-status="101"]:open')).to_have_count(1)
    expect(mirror_status).to_be_focused()
    assert mirror_status.evaluate("select => select === window.statusOpenBeforePoll")
    mirror.keyboard.press("Escape")
    mirror.locator("#pageTitle").focus()
    expect(mirror.locator('select[data-status="101"]')).to_have_value("Concluído",timeout=11000)
    assert fake.attempts == 3
    page.reload(wait_until="networkidle")
    main_view(page,"Demandas")
    expect(page.locator('select[data-status="101"]')).to_have_value("Concluído")
    context,viewer=open_session("ops@fixture.test")
    assert viewer.evaluate("db.incomes.length") == 0
    assert viewer.evaluate("db.clients.some(c => 'value' in c)") is False
    expect(viewer.locator('#sidebar [data-value="cash"]')).to_have_count(0)
    viewer.goto(f"{BASE}/#cash",wait_until="networkidle")
    main_view(viewer,"Visão geral")
    viewer.goto(f"{BASE}/#clients/61",wait_until="networkidle")
    main_view(viewer,"Linha Arquitetura")
    expect(viewer.get_by_role("button",name="Excluir cliente",exact=True)).to_have_count(0)
    viewer.goto(f"{BASE}/#services",wait_until="networkidle")
    main_view(viewer,"Demandas")
    delete_button = viewer.locator('[data-act="demand-delete"][data-id="110"]')
    confirm = viewer.locator("#confirmDialog")
    fake.failure = True
    delete_button.click()
    confirm.get_by_role("button",name="Excluir",exact=True).click()
    expect(viewer.locator("#toast")).to_contain_text("Não foi possível confirmar")
    expect(delete_button).to_be_visible()
    delete_button.click()
    confirm.get_by_role("button",name="Excluir",exact=True).click()
    expect(delete_button).to_have_count(0)
    assert fake.get(["bow_studio_v8","data","operations","services","r_110"]) is None
    touch_context,touch_page=open_session("ops@fixture.test",touch=True)
    touch_status = touch_page.locator('select[data-status="101"]')
    touch_status.tap(position={"x":12,"y":20})
    expect(touch_page.locator('select[data-status="101"]:open')).to_have_count(1)
    touch_page.keyboard.press("Escape")
    touch_status.select_option("Em andamento")
    expect(touch_page.locator("#toast")).to_contain_text("Status alterado")
    for c in [first,second,context,touch_context]:
        c.close()
    print("Sincronização HTTP simulada: rollback, concorrência ETag, atualização entre sessões e login passaram.")

def access_flows(browser):
    fake = Cloud()
    applicant = app_context(browser, viewport={"width":390,"height":844},service_workers="block")
    admin = app_context(browser, viewport={"width":1440,"height":1000},service_workers="block",reduced_motion="reduce")
    for context in [applicant,admin]:
        context.route("**/*",fake.handle)

    page = applicant.new_page()
    page.goto(BASE,wait_until="networkidle")
    page.get_by_role("button",name="Criar conta",exact=True).click()
    expect(page.locator("#loginTitle")).to_have_text("Crie sua conta")
    check_width(page)
    check_axe(page,"Cadastro de conta")
    shot(page,"cadastro-390")
    register = page.locator("#registerForm")
    register.get_by_label("Nome",exact=True).fill("Nova Pessoa")
    register.get_by_label("E-mail",exact=True).fill("nova@fixture.test")
    password = register.get_by_label("Senha",exact=True)
    password.fill("fixture-password")
    register.get_by_role("button",name="Mostrar senha").first.click()
    expect(password).to_have_attribute("type","text")
    register.get_by_role("button",name="Ocultar senha").click()
    expect(password).to_have_attribute("type","password")
    expect(register.locator("#passwordStrength")).to_have_text("Razoável")
    confirmation = register.get_by_label("Confirmar senha")
    confirmation_toggle = register.get_by_role("button",name="Mostrar confirmação de senha")
    confirmation_toggle.click()
    expect(confirmation).to_have_attribute("type","text")
    register.get_by_role("button",name="Ocultar confirmação de senha").click()
    expect(confirmation).to_have_attribute("type","password")
    confirmation.fill("fixture-incorrect")
    assert not confirmation.evaluate("field => field.validity.valid")
    confirmation.fill("fixture-password")
    register.get_by_role("checkbox",name=re.compile(r"Li e aceito")).check()
    page.get_by_role("button",name="Criar minha conta").click()
    expect(page.locator("#accessNotice")).to_have_text("E-mail de confirmação enviado.")
    assert fake.verification_messages == 1
    page.reload(wait_until="networkidle")
    expect(page.locator("#loginTitle")).to_have_text("Confirme seu e-mail")
    expect(page.locator("#appShell")).not_to_be_visible()
    page.get_by_role("button",name="Já confirmei o e-mail").click()
    expect(page.locator("#accessNotice")).to_have_text("O e-mail ainda aguarda confirmação.")
    fake.confirmed_email = True
    page.get_by_role("button",name="Já confirmei o e-mail").click()
    expect(page.locator("#accessRequestForm").get_by_label("Nome",exact=True)).to_have_value("Nova Pessoa")
    page.get_by_role("button",name="Solicitar acesso",exact=True).click()
    expect(page.locator("#loginTitle")).to_have_text("Aguardando aprovação")
    expect(page.locator("#appShell")).not_to_be_visible()
    acceptance = fake.get(["bow_studio_v8","accessRequests","applicant","acceptance"])
    assert acceptance == {"terms":"2026-12-02","privacy":"2026-12-02","acceptedAt":{".sv":"timestamp"}}

    owner = admin.new_page()
    owner.goto(BASE,wait_until="networkidle")
    login = owner.locator("#loginForm")
    login.locator('input[name="email"]').fill("admin@fixture.test")
    login.get_by_label("Senha",exact=True).fill("fixture-password")
    owner.get_by_role("button",name="Entrar",exact=True).click()
    main_view(owner,"Visão geral")
    nav(owner,"settings")
    act(owner,"members-open")
    owner.get_by_role("button",name="Aprovar cadastro").click()
    expect(owner.locator('#recordDialog select[name="role"]')).to_have_value("operations")
    owner.get_by_role("button",name="Aprovar acesso").click()
    expect(owner.get_by_text("Nenhum cadastro aguardando aprovação.")).to_be_visible()
    page.get_by_role("button",name="Verificar aprovação").click()
    main_view(page,"Visão geral")
    assert page.evaluate("db.clients.length") == 4
    assert page.evaluate("db.incomes.length") == 0

    for context in [applicant,admin]:
        context.close()
    print("Cadastro, confirmação de e-mail, solicitação e aprovação passaram com transporte simulado.")

def google_and_password_recovery(browser):
    fake = Cloud()
    fake.google_enabled = True
    context = app_context(browser, viewport={"width":1440,"height":900},service_workers="block",reduced_motion="reduce")
    context.route("**/*",fake.handle)
    page = context.new_page()
    page.goto(BASE,wait_until="networkidle")
    page.evaluate("""() => {
        const offer = new Event('beforeinstallprompt', { cancelable: true });
        offer.prompt = async () => { window.installPromptOpened = true; };
        offer.userChoice = Promise.resolve({ outcome: 'accepted' });
        window.dispatchEvent(offer);
    }""")
    install = page.get_by_role("button",name="Instalar app")
    expect(install).not_to_be_visible()
    for email in ["admin@fixture.test","naocadastrado@fixture.test"]:
        page.get_by_role("button",name="Esqueci minha senha").click()
        page.locator("#resetForm").get_by_label("E-mail").fill(email)
        page.get_by_role("button",name="Enviar link de recuperação").click()
        expect(page.locator("#loginNotice")).to_have_text("Se houver uma conta elegível para recuperação, enviaremos um link para o e-mail informado.")
    assert fake.password_resets == ["admin@fixture.test","naocadastrado@fixture.test"]
    page.get_by_role("button",name="Continuar com Google").click()
    expect(page.locator("#loginTitle")).to_have_text("Solicite acesso")
    expect(page.locator("#appShell")).not_to_be_visible()
    expect(page.locator("#accessRequestForm").get_by_label("Nome")).to_have_value("Pessoa Google")
    page.locator("#accessRequestForm").get_by_role("checkbox").check()
    page.get_by_role("button",name="Solicitar acesso",exact=True).click()
    expect(page.locator("#loginTitle")).to_have_text("Aguardando aprovação")
    assert fake.get(["bow_studio_v8","members","google"]) is None
    fake.root["bow_studio_v8"]["members"]["google"] = {"name":"Pessoa Google","role":"operations"}
    page.get_by_role("button",name="Verificar aprovação").click()
    main_view(page,"Visão geral")
    expect(install).to_be_visible()
    install.click()
    assert page.evaluate("window.installPromptOpened") is True
    expect(install).not_to_be_visible()
    assert page.evaluate("db.incomes.length") == 0
    context.close()

    fake.google_credential = "fixture-link"
    context = app_context(browser, service_workers="block",reduced_motion="reduce")
    context.route("**/*",fake.handle)
    page = context.new_page()
    page.goto(BASE,wait_until="networkidle")
    page.get_by_role("button",name="Continuar com Google").click()
    expect(page.locator("#loginNotice")).to_contain_text("opção de vincular")
    page.get_by_role("checkbox",name="Vincular esta conta ao Google ao entrar").check()
    page.locator("#loginForm").get_by_label("Senha",exact=True).fill("fixture-password")
    page.get_by_role("button",name="Entrar",exact=True).click()
    main_view(page,"Visão geral")
    assert fake.google_links == 1
    assert page.evaluate("BowStore.profile.uid") == "test"
    context.close()
    print("Recuperação de senha, Google, vínculo de conta e aprovação passaram com transporte simulado.")

def recovery_flows(browser):
    context = app_context(browser, viewport={"width":390,"height":844},service_workers="block")
    page = context.new_page()
    go(page,"dashboard")
    expect(page.get_by_role("heading",name="Recupere seus dados")).to_be_visible()
    check_width(page)
    check_axe(page,"Recuperação local")
    shot(page,"recuperar-dados-390")
    act(page,"backup-import")
    form = page.locator("#recordDialog")
    form.locator("input[type=file]").set_input_files({"name":"firebase.json","mimeType":"application/json",
                                                      "buffer":json.dumps({"bow_studio_v7":fixtures()}).encode()})
    form.get_by_role("button",name="Validar backup").click()
    page.locator("#confirmDialog").get_by_role("button",name="Migrar").click()
    expect(page.locator("#toast")).to_have_text("Dados migrados.")
    page.reload(wait_until="networkidle")
    expect(page.get_by_role("heading",name="Recupere seus dados")).not_to_be_visible()
    assert page.evaluate("db.clients.length") == 4
    context.close()

    context = app_context(browser, service_workers="block")
    context.add_init_script("localStorage.setItem('bow_studio_db_v7',"+json.dumps(json.dumps(fixtures()))+")")
    page = context.new_page()
    go(page,"dashboard")
    main_view(page,"Visão geral")
    assert page.evaluate("db.clients.length") == 4
    assert page.evaluate("db.incomes.length") == 6
    assert page.evaluate("db.projects.some(row => row.id === 'legacy-61')")
    page.reload(wait_until="networkidle")
    assert page.evaluate("db.clients.length") == 4
    context.close()

    context = app_context(browser, service_workers="block")
    legacy = {"incomes":[{"id":1,"description":"Última conta","value":25,"due":"2026-11-18","status":"Pendente"}]}
    context.add_init_script("localStorage.setItem('bow_studio_db_v7',"+json.dumps(json.dumps(legacy))+")")
    page = context.new_page()
    go(page,"receivables")
    expect(page.get_by_role("button",name="Última conta",exact=True)).to_be_visible()
    act(page,"income-delete")
    page.locator("#confirmDialog").get_by_role("button",name="Excluir",exact=True).click()
    expect(page.get_by_role("button",name="Última conta",exact=True)).to_have_count(0)
    page.reload(wait_until="networkidle")
    main_view(page,"Contas a receber")
    assert page.evaluate("db.incomes.length") == 0
    context.close()
    print("Importação, recuperação automática e exclusão persistente do último registro passaram.")

def privacy_flows(browser, local_page):
    control = browser.new_context(viewport={"width":390,"height":844},color_scheme="dark",service_workers="block")
    page = control.new_page()
    page.goto(BASE,wait_until="networkidle")
    banner = page.get_by_role("region",name="Você controla suas preferências")
    expect(banner).to_be_visible()
    expect(banner).to_have_css("backdrop-filter",re.compile(r"blur\("))
    assert banner.evaluate("""banner => {
        const bounds = banner.getBoundingClientRect();
        const [reject, accept] = [...banner.querySelectorAll('[data-cookie-choice]')].map(button => button.getBoundingClientRect());
        const manage = banner.querySelector('[data-cookie-preferences]').getBoundingClientRect();
        return Math.abs(reject.left + accept.right - bounds.left - bounds.right) < 2 &&
            Math.abs(reject.top - accept.top) < 1 && manage.top >= Math.max(reject.bottom, accept.bottom) &&
            Math.abs(manage.left + manage.right - bounds.left - bounds.right) < 2;
    }""")
    shot(page,"banner-cookies-390")
    page.set_viewport_size({"width":1440,"height":900})
    shot(page,"banner-cookies-desktop")
    page.set_viewport_size({"width":390,"height":844})
    banner.get_by_role("button",name="Gerenciar preferências").click()
    dialog = page.get_by_role("dialog",name="Preferências de cookies")
    expect(banner).not_to_be_visible()
    expect(dialog).to_have_css("backdrop-filter",re.compile(r"blur\("))
    shot(page,"preferencias-cookies-390")
    expect(dialog.get_by_role("checkbox",name="Analíticos")).not_to_be_checked()
    expect(dialog.get_by_role("checkbox",name="Marketing")).not_to_be_checked()
    dialog.get_by_role("checkbox",name="Analíticos").check()
    dialog.get_by_role("button",name="Salvar preferências").click()
    page.reload(wait_until="networkidle")
    expect(banner).not_to_be_visible()
    page.get_by_role("button",name="Preferências de cookies",exact=True).click()
    expect(dialog.get_by_role("checkbox",name="Analíticos")).to_be_checked()
    expect(dialog.get_by_role("checkbox",name="Marketing")).not_to_be_checked()
    dialog.get_by_role("button",name="Recusar opcionais").click()
    consent = page.evaluate("JSON.parse(localStorage.getItem('bow-cookie-consent'))")
    assert consent["version"] == "2026-12-02" and consent["savedAt"] and not consent["analytics"] and not consent["marketing"]

    for filename, title in [("privacidade","Política de Privacidade"),("termos","Termos de Uso"),("cookies","Política de Cookies")]:
        response = page.goto(f"{BASE}/{filename}.html",wait_until="networkidle")
        assert response.ok
        expect(page.get_by_role("heading",name=title,level=1)).to_be_visible()
        for width in WIDTHS:
            page.set_viewport_size({"width":width,"height":900})
            check_width(page)
            shot(page,f"{filename}-{width}")
        check_axe(page,title)
    control.close()

    page = local_page
    go(page,"clients/61")
    act(page,"privacy-record")
    with page.expect_download() as output:
        act(page,"privacy-export-record")
    assert json.loads(Path(output.value.path()).read_text(encoding="utf-8"))["record"]["id"] == 61
    act(page,"privacy-anonymize")
    page.locator("#confirmDialog").get_by_role("button",name="Anonimizar",exact=True).click()
    expect(page.locator("#pageTitle")).to_contain_text("Cliente anonimizado")
    assert page.evaluate("db.projects.some(project => String(project.clientId) === '61')")
    assert page.evaluate("db.services.some(item => String(item.clientId) === '61')")
    page.keyboard.press("Escape")
    go(page,"crm")
    act(page,"lead-open")
    act(page,"privacy-record")
    with page.expect_download() as output:
        act(page,"privacy-export-record")
    lead = json.loads(Path(output.value.path()).read_text(encoding="utf-8"))["record"]
    act(page,"privacy-anonymize")
    page.locator("#confirmDialog").get_by_role("button",name="Anonimizar",exact=True).click()
    expect(page.locator("#recordDialog")).to_contain_text("Oportunidade anonimizada")
    assert page.evaluate("id => BowDomain.find(db.leads,id).anonymizedAt",lead["id"])
    page.keyboard.press("Escape")

    fake = Cloud()
    context = app_context(browser,reduced_motion="reduce",service_workers="block",accept_downloads=True)
    context.route("**/*",fake.handle)
    page = context.new_page()
    page.goto(f"{BASE}/#settings",wait_until="networkidle")
    form = page.locator("#loginForm")
    form.locator('input[name="email"]').fill("admin@fixture.test")
    form.get_by_label("Senha",exact=True).fill("fixture-password")
    form.get_by_role("button",name="Entrar",exact=True).click()
    main_view(page,"Configurações")
    act(page,"privacy-own")
    act(page,"privacy-accept")
    page.locator("#confirmDialog").get_by_role("button",name="Aceitar documentos").click()
    expect(page.locator("#recordDialog")).to_contain_text("Aceite registrado")
    with page.expect_download() as output:
        act(page,"privacy-export-own")
    data = json.loads(Path(output.value.path()).read_text(encoding="utf-8"))
    assert data["account"]["uid"] == "test" and data["legalAcceptances"]["2026-12-02"]["terms"] == "2026-12-02"
    assert "fixture-test" not in json.dumps(data)
    act(page,"privacy-delete-account")
    page.locator("#confirmDialog").get_by_role("button",name="Enviar solicitação").click()
    expect(page.locator("#recordDialog")).to_contain_text("Solicitação de exclusão enviada")
    shot(page,"meus-dados")
    page.keyboard.press("Escape")
    act(page,"privacy-queue")
    expect(page.locator("#recordDialog")).to_contain_text("admin@fixture.test")
    context.close()
    print("Documentos, consentimento, exportações, anonimização, aceite e solicitações de privacidade passaram.")

def agents_flows(browser):
    fake = Cloud()
    fake.agents_enabled = True
    context = app_context(browser,reduced_motion="reduce",service_workers="block")
    context.route("**/*",fake.handle)
    page = context.new_page()
    page.goto(f"{BASE}/#services",wait_until="networkidle")
    form = page.locator("#loginForm")
    form.locator('input[name="email"]').fill("ops@fixture.test")
    form.get_by_label("Senha",exact=True).fill("fixture-password")
    form.get_by_role("button",name="Entrar",exact=True).click()
    main_view(page,"Demandas")
    page.get_by_role("button",name="Agentes",exact=True).click()
    dialog = page.get_by_role("dialog",name="Agentes")
    expect(dialog).to_be_visible()
    assert dialog.locator("[data-agent-form]").count(), (dialog.inner_text(), page.locator("#toast").text_content())
    dialog.locator('select[name="clientId"]').select_option("61")
    dialog.locator('select[name="projectId"]').select_option("legacy-61")
    dialog.get_by_label("Mensagem").fill("Monte uma pauta de revisão.")
    attempts = fake.attempts
    dialog.get_by_role("button",name="Enviar mensagem").click()
    expect(dialog.get_by_role("heading",name="Prévia das demandas")).to_be_visible()
    assert fake.attempts == attempts
    for width in WIDTHS:
        page.set_viewport_size({"width":width,"height":900})
        check_width(page)
        shot(page,f"agentes-{width}")
    check_axe(page,"Painel de agentes")
    dialog.get_by_role("button",name="Criar demandas",exact=True).click()
    page.locator("#confirmDialog").get_by_role("button",name="Cancelar").click()
    assert fake.attempts == attempts
    dialog.get_by_role("button",name="Criar demandas",exact=True).click()
    page.locator("#confirmDialog").get_by_role("button",name="Confirmar criação").click()
    expect(dialog).to_contain_text("Demandas criadas.")
    assert fake.attempts == attempts + 1
    assert page.evaluate("""db.services.some(item => item.title === 'Preparar pauta de teste'
        && String(item.clientId) === '61' && item.projectId === 'legacy-61'
        && item.history.some(row => row.text.includes('Assistente de Demandas')))""")
    page.keyboard.press("Escape")
    page.get_by_role("button",name="Agentes",exact=True).click()
    expect(dialog).to_contain_text("Monte uma pauta de revisão.")
    types = dialog.locator('select[name="agent"]')
    assert types.locator('option[value="finance"]').count() == 0
    assert "perfil autorizado" in page.evaluate("""async () => {
        try { await BowStore.askAgent({agent:'finance',text:'Mostre o caixa'}); return ''; }
        catch (error) { return error.message; }
    }""")
    for count,(agent,prompt) in enumerate([("social","Escreva uma legenda"),("summary","Resuma os prazos"),("traffic","Analise a campanha")],start=2):
        types.select_option(agent)
        if agent == "summary":
            dialog.locator('select[name="clientId"]').select_option("61")
        if agent == "traffic":
            dialog.get_by_label("Investimento em mídia").fill("500")
            dialog.get_by_label("Impressões").fill("5000")
            dialog.get_by_label("Cliques").fill("100")
        dialog.get_by_label("Mensagem").fill(prompt)
        dialog.get_by_role("button",name="Enviar mensagem").click()
        expect(dialog.locator(".agent-turn")).to_have_count(count)
    assert fake.attempts == attempts + 1
    page.keyboard.press("Escape")
    act(page,"demand-open")
    dialog_demand = page.locator("#recordDialog")
    dialog_demand.get_by_role("button",name="Sugerir checklist").click()
    expect(dialog.get_by_label("Mensagem")).to_have_value("Sugira um checklist para esta demanda.")
    context.close()
    print("Agentes, prévia, cancelamento, gravação confirmada, atalhos e restrição financeira passaram com Firebase e modelo simulados.")

def observe_login_symbol(page):
    page.evaluate("""() => {
        const original = THREE.Object3D.prototype.updateMatrixWorld;
        THREE.Object3D.prototype.updateMatrixWorld = function (force) {
            if (this.geometry?.type === 'ExtrudeGeometry') {
                const spin = this.parent.parent;
                window.loginPose = { yaw: spin.rotation.y, pitch: spin.parent.rotation.x, height: spin.parent.parent.position.y };
            }
            return original.call(this, force);
        };
    }""")
    page.wait_for_function("() => Boolean(window.loginPose)")

def login_symbol_gestures(page, canvas):
    observe_login_symbol(page)
    bounds = canvas.bounding_box()
    x, y = bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2
    page.mouse.move(bounds["x"] + 4, bounds["y"] + 4)
    expect(canvas).to_have_css("cursor", "auto")
    page.mouse.move(x, y)
    expect(canvas).to_have_css("cursor", "grab")
    before = page.evaluate("window.loginPose")
    page.mouse.down()
    expect(canvas).to_have_css("cursor", "grabbing")
    page.mouse.move(x + 105, y + 48, steps=5)
    page.wait_for_function("before => loginPose.yaw > before.yaw + .6 && loginPose.pitch > before.pitch + .12", arg=before)
    page.mouse.up()
    expect(canvas).not_to_have_class(re.compile(r"\bis-grabbing\b"))
    page.mouse.move(x, y)
    before = page.evaluate("window.loginPose")
    page.mouse.click(x, y)
    page.wait_for_function("height => loginPose.height > height + .45", arg=before["height"])
    shot(page,"simbolo-salto-desktop")
    page.wait_for_function("() => loginPose.height < .23")

    page.set_viewport_size({"width":390,"height":844})
    bounds = canvas.bounding_box()
    x, y = bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2
    before = page.evaluate("window.loginPose")
    page.touchscreen.tap(x, y)
    page.wait_for_function("height => loginPose.height > height + .4", arg=before["height"])
    expect(canvas).to_have_css("touch-action", "pan-y")
    shot(page,"simbolo-toque-390")
    page.set_viewport_size({"width":1440,"height":900})

def login_password_visibility(page, theme):
    form = page.locator("#loginForm")
    password = form.get_by_label("Senha",exact=True)
    toggle = form.locator('.password-toggle')
    expect(toggle).to_have_accessible_name("Mostrar senha")
    assert toggle.inner_text() == ""
    eye = toggle.locator("svg path").get_attribute("d")
    bounds = toggle.bounding_box()
    assert bounds["width"] >= 44 and bounds["height"] >= 44

    password.fill("senha-ficticia")
    toggle.click()
    expect(password).to_have_attribute("type","text")
    expect(toggle).to_have_accessible_name("Ocultar senha")
    expect(toggle).to_have_css("outline-style","none")
    assert toggle.locator("svg path").get_attribute("d") != eye
    shot(page,f"senha-icone-{theme}")

    page.mouse.move(1,1)
    password.focus()
    page.keyboard.press("Tab")
    expect(toggle).to_be_focused()
    expect(toggle).not_to_have_css("background-color","rgba(0, 0, 0, 0)")
    expect(toggle).to_have_css("outline-style","none")
    page.keyboard.press("Enter")
    expect(password).to_have_attribute("type","password")
    expect(toggle).to_have_accessible_name("Mostrar senha")
    expect(password).to_have_value("senha-ficticia")
    password.clear()
    password.evaluate("input => input.blur()")
    toggle.evaluate("button => button.blur()")

def login_scene_loading(browser):
    context = app_context(browser, viewport={"width":1440,"height":900}, color_scheme="dark", service_workers="block")
    page = context.new_page()
    pending_scene = []
    page.route("**/app/login-scene.mjs", lambda route: pending_scene.append(route))
    page.goto(BASE,wait_until="domcontentloaded")
    artwork = page.locator("#loginArt")
    expect(artwork).to_have_css("animation-name","login-art-entrance")
    preview = artwork.locator(".login-symbol")
    expect(preview).to_be_visible()
    expect(preview).to_have_attribute("src", "./app/login-symbol.png")
    page.wait_for_function("() => document.querySelector('.login-symbol').naturalWidth > 0")
    expect(artwork.locator("canvas")).to_have_count(0)
    shot(page,"simbolo-carregando-desktop")
    assert pending_scene
    pending_scene[0].continue_()
    expect(artwork).to_have_attribute("data-rendering", "webgl")
    expect(preview).to_be_hidden()
    expect(artwork.locator("canvas")).to_be_visible()
    context.close()

def wait_for_grainient(page, uniform, minimum):
    page.wait_for_function("""({uniform, minimum}) => {
        const canvas = document.querySelector('#grainientBackground canvas');
        const gl = canvas?.getContext('webgl2');
        const program = gl?.getParameter(gl.CURRENT_PROGRAM);
        return program && gl.getUniform(program, gl.getUniformLocation(program, uniform)) >= minimum;
    }""", arg={"uniform":uniform, "minimum":minimum})

def login_design(browser):
    login_scene_loading(browser)
    for theme in ("dark", "light"):
        context = app_context(browser, color_scheme=theme, viewport={"width":1440,"height":900}, has_touch=theme=="dark", service_workers="block")
        page = context.new_page()
        console_errors = []
        page.on("pageerror", lambda error: console_errors.append(str(error)))
        page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
        page.goto(BASE,wait_until="networkidle")

        screen = page.locator("#loginScreen")
        title = screen.get_by_role("heading",name="Acesse o workspace")
        expect(screen).to_have_attribute("data-theme",theme)
        expect(title).to_be_visible()
        expect(screen.get_by_role("button",name="Entrar",exact=True)).to_have_css("background-color","rgb(255, 68, 42)")
        footer_color = "rgb(255, 255, 255)" if theme == "dark" else "rgb(35, 25, 24)"
        expect(screen.locator(".login-legal a").first).to_have_css("color",footer_color)
        expect(screen.get_by_role("button",name="Criar conta",exact=True)).to_have_css("color",footer_color)
        expect(screen.get_by_role("link",name="Abrir workspace local")).to_be_visible()
        logo = screen.get_by_role("img",name="B0W Studio")
        assert logo.evaluate("image => image.naturalWidth === 707 && image.naturalHeight === 244")
        assert logo.evaluate("image => Math.abs(image.width / image.height - 707 / 244) < 0.1")
        assert logo.evaluate("image => getComputedStyle(image).filter") == ("brightness(0)" if theme == "light" else "none")
        assert "blur(" in screen.locator(".login-card").evaluate("card => getComputedStyle(card).backdropFilter")
        assert title.evaluate("heading => getComputedStyle(heading).fontFamily").startswith("Satoshi")
        assert "Satoshi" in screen.locator('#loginForm input').first.evaluate("input => getComputedStyle(input).fontFamily")
        slogan = screen.locator(".login-slogan")
        expect(slogan).to_have_text("Mais Marca. Menos Ruído")
        assert "Satoshi" in slogan.evaluate("text => getComputedStyle(text).fontFamily")
        artwork = screen.locator("#loginArt")
        canvas = artwork.locator("canvas")
        background = page.locator("#grainientBackground")
        expect(background).to_have_attribute("data-rendering","webgl")
        expect(background).to_have_attribute("aria-hidden","true")
        wait_for_grainient(page,"uReveal",.95)
        expect(artwork).to_have_css("background-image","none")
        expect(canvas).to_have_attribute("aria-hidden","true")
        assert canvas.evaluate("canvas => canvas.width <= canvas.clientWidth * 2")
        check_axe(page,f"Login {theme}")
        shot(page,f"login-{theme}-desktop")
        login_password_visibility(page,theme)
        if theme == "dark":
            page.mouse.move(30,400)
            page.mouse.move(180,450,steps=6)
            wait_for_grainient(page,"uStirCount",1)
            page.mouse.click(36,400)
            wait_for_grainient(page,"uSwirlCount",1)
            login_symbol_gestures(page,canvas)

        for width in WIDTHS:
            page.set_viewport_size({"width":width,"height":844 if width < 768 else 900})
            check_width(page)
            assert slogan.evaluate("text => text.scrollWidth <= text.clientWidth && getComputedStyle(text).whiteSpace === 'nowrap'")
            assert title.evaluate("heading => heading.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(heading).lineHeight))")
            assert screen.locator(".login-legal").evaluate("""footer => {
                const bounds = footer.getBoundingClientRect();
                const items = [...footer.children].map(item => item.getBoundingClientRect());
                return items.length === 4 && items.every(item =>
                    Math.abs(item.top - items[0].top) < 1 && item.left >= bounds.left - 1 && item.right <= bounds.right + 1
                );
            }""")
            expect(canvas).to_be_visible()
            shot(page,f"login-{theme}-{width}")
        page.set_viewport_size({"width":390,"height":844})
        if theme == "dark":
            toggle = screen.locator('#loginForm .password-toggle')
            toggle.tap()
            expect(screen.locator("#loginPassword")).to_have_attribute("type","text")
            expect(toggle).to_have_css("outline-style","none")
            toggle.tap()
            expect(screen.locator("#loginPassword")).to_have_attribute("type","password")
        check_axe(page,f"Login {theme} no celular")
        shot(page,f"login-{theme}-mobile")

        alternate = "light" if theme == "dark" else "dark"
        page.emulate_media(color_scheme=alternate)
        expect(screen).to_have_attribute("data-theme",alternate)
        email = screen.locator("#loginForm").get_by_label("Usuário ou e-mail",exact=True)
        email.fill("equipe@fixture.test")
        screen.locator("#loginThemeToggle").focus()
        page.keyboard.press("Enter")
        expect(screen).to_have_attribute("data-theme",theme)
        expect(email).to_have_value("equipe@fixture.test")
        page.set_viewport_size({"width":1440,"height":900})
        page.emulate_media(reduced_motion="reduce")
        expect(artwork).to_have_css("animation-name","none")
        expect(screen.locator("#loginArt canvas")).to_have_count(0)
        expect(background.locator("canvas")).to_have_count(0)
        expect(background).to_have_css("background-image",re.compile(r"linear-gradient"))
        expect(screen.locator(".login-symbol")).to_be_visible()
        expect(screen.locator(".login-symbol")).to_have_css("animation-name","none")
        page.reload(wait_until="networkidle")
        expect(screen).to_have_attribute("data-theme",theme)
        assert not console_errors, console_errors
        context.close()
    print("Login claro e escuro, arraste, clique, toque, responsividade, movimento reduzido e acessibilidade passaram.")

def workspace_background(browser):
    fake = Cloud()
    context = app_context(browser, color_scheme="light", viewport={"width":1440,"height":900}, service_workers="block")
    context.route("**/*", fake.handle)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.goto(BASE, wait_until="networkidle")
    background = page.locator("#grainientBackground")
    expect(background).to_have_attribute("data-theme", "light")
    expect(background).to_have_attribute("data-rendering", "webgl")
    wait_for_grainient(page,"uReveal",.95)
    background.locator("canvas").evaluate("canvas => { window.originalGrainient = canvas; }")

    form = page.locator("#loginForm")
    form.locator('input[name="email"]').fill("admin@fixture.test")
    form.get_by_label("Senha",exact=True).fill("fixture-password")
    form.get_by_role("button",name="Entrar",exact=True).click()
    main_view(page,"Visão geral")
    expect(background).to_have_attribute("data-mode", "workspace")
    expect(background).to_have_attribute("data-theme", "dark")
    expect(background).to_have_css("position", "fixed")
    wait_for_grainient(page,"uReveal",.95)
    assert background.locator("canvas").evaluate("canvas => canvas === window.originalGrainient")
    page.mouse.click(1432,250)
    wait_for_grainient(page,"uSwirlCount",1)
    shot(page,"workspace-grainient-desktop")

    nav(page,"services")
    main_view(page,"Demandas")
    page.set_viewport_size({"width":390,"height":844})
    check_width(page)
    assert background.locator("canvas").evaluate("canvas => canvas === window.originalGrainient")
    shot(page,"workspace-grainient-390")

    act(page,"profile")
    page.get_by_role("button",name="Sair",exact=True).click()
    expect(page.locator("#loginScreen")).to_be_visible()
    expect(background).to_have_attribute("data-mode", "login")
    expect(background).to_have_attribute("data-theme", "light")
    assert background.locator("canvas").evaluate("canvas => canvas === window.originalGrainient")
    assert not errors, errors
    context.close()
    print("O fundo contínuo foi validado no login, no workspace, na navegação e na saída.")

def bank_yield_flows(page):
    go(page,"clients")
    client = page.locator('#view .record-link[data-act="client-open"][data-id="900"]')
    page.evaluate("""() => BowApp.save(data => {
        data.clients.push({ id: 900, name: 'Rendimento banco ajuste', status: 'Ativo' });
        data.incomes.push({ id: 901, clientId: 900, description: 'Rendimento de teste', status: 'Recebido',
            date: '2026-11-01', paidAt: '2026-11-03', value: 45.20 });
    })""")
    expect(client).to_be_visible()
    before = page.evaluate("BowDomain.financially(db).balance")
    page.reload(wait_until="networkidle")
    main_view(page,"Clientes")
    expect(client).to_have_count(0)
    assert page.evaluate("BowDomain.financially(db).balance") == before
    go(page,"cash")
    main_view(page,"Caixa e extrato")
    row = page.get_by_role("row").filter(has_text="Rendimento de teste")
    expect(row).to_contain_text("Rendimento bancário")
    page.reload(wait_until="networkidle")
    expect(row).to_have_count(1)
    assert page.evaluate("BowDomain.find(db.cashEntries,901).date") == "2026-11-03"
    assert page.evaluate("BowDomain.find(db.clients,900).archivedAt")
    shot(page,"rendimento-no-caixa")
    print("Rendimento reclassificado e persistido no caixa com o saldo preservado.")

def appearance_flows(page):
    go(page,"dashboard")
    header = page.locator("#topbar")
    title = header.get_by_role("heading", name="Visão geral")
    assert title.evaluate("element => getComputedStyle(element).fontFamily").startswith("Satoshi")
    expect(header.get_by_role("group", name="Ações da visão geral")).to_be_visible()
    expect(header.get_by_role("button", name="Buscar no workspace")).to_be_visible()
    expect(page.locator(".overview-performance .chart-line[d*=' C']")).to_have_count(2)
    header.get_by_role("button", name="Configurações").focus()
    page.keyboard.press("Enter")
    main_view(page,"Configurações")
    font = page.get_by_label("Fonte dos títulos")
    font.select_option("clash")
    assert page.locator("#pageTitle").evaluate("element => getComputedStyle(element).fontFamily").startswith('"Clash Display"')
    page.reload(wait_until="networkidle")
    expect(font).to_have_value("clash")
    expect(page.locator("#appShell")).to_have_attribute("data-heading-font", "clash")
    font.select_option("satoshi")
    go(page,"dashboard")
    assert title.evaluate("element => getComputedStyle(element).fontFamily").startswith("Satoshi")
    print("Cabeçalho, gráfico contínuo e preferência de tipografia verificados.")

def run():
    with sync_playwright() as p:
        options = {"headless":True}
        phase = os.environ.get("BOW_TEST_PHASE", "all")
        if phase in ("all","login"):
            options["args"] = ["--use-angle=swiftshader","--enable-unsafe-swiftshader"]
        if os.environ.get("BOW_CHROMIUM"):
            options["executable_path"]=os.environ["BOW_CHROMIUM"]
        browser=p.chromium.launch(**options)
        context=app_context(browser, viewport={"width":1440,"height":1000},accept_downloads=True,timezone_id="America/Sao_Paulo",reduced_motion="reduce")
        # O visualizador de PDF do Chromium usa recursos internos do navegador.
        context.route(re.compile(r"^https?://"),lambda route:route.continue_() if urlparse(route.request.url).netloc==urlparse(BASE).netloc else route.abort())
        page=context.new_page()
        page.set_default_timeout(8000)
        page.clock.set_fixed_time(TS)
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.on("console",lambda message:errors.append(message.text) if message.type == "error" else None)
        page.goto(BASE,wait_until="networkidle")
        expect(page.locator("#appShell")).not_to_be_visible()
        shot(page,"login")
        fixture_import(page)
        if phase in ("all","screens"):
            snapshots(page)
            print("Capturas, axe e responsividade do celular ao ultrawide passaram.")
        if phase in ("all","fold"):
            collapsible_flows(page)
        if phase in ("all","flows"):
            demand_flows(page)
            print("Alteração direta, lote, Kanban, busca, checklist, comentários e armazenamento passaram.")
            feature_flows(page)
            offline_preview(page,context)
        if phase in ("all","records"):
            record_management_flows(page)
        if phase in ("all","bank-yield"):
            bank_yield_flows(page)
        if phase in ("all","appearance"):
            appearance_flows(page)
        assert not errors, errors
        if phase in ("all","cloud"):
            cloud_flows(browser)
        if phase in ("all","access"):
            access_flows(browser)
            google_and_password_recovery(browser)
            recovery_flows(browser)
        if phase in ("all","privacy"):
            privacy_flows(browser,page)
        if phase in ("all","agents"):
            agents_flows(browser)
        if phase in ("all","login"):
            login_design(browser)
            workspace_background(browser)
        browser.close()

if __name__ == "__main__":
    run()
