/**
 * Gerador de prompt profissional para o Claude (seção Prompts).
 *
 * A pessoa escolhe o nicho, preenche os dados da empresa só se quiser e
 * aperta CRIAR PROMPT. O prompt sai específico do nicho — estrutura de
 * seções, conversão, paleta, tipografia e funcionalidades próprias de
 * cada ramo, vindas do dicionário abaixo — e não um texto genérico com
 * o nome trocado. Dado não preenchido vira instrução explícita de
 * placeholder sinalizado: o Claude não deve inventar telefone, preço,
 * endereço nem horário.
 */

export type GoalId = "whatsapp" | "agendar" | "delivery" | "leads";
export type StyleId = "cinematografico" | "claro" | "vibrante";

export interface PromptFormState {
  nicheId: string | null;
  customNiche: string;
  companyName: string;
  city: string;
  whatsapp: string;
  instagram: string;
  address: string;
  hours: string;
  services: string;
  brandColors: string;
  differential: string;
  goal: GoalId;
  style: StyleId;
  opening: boolean;
  heroVideo: boolean;
  pwa: boolean;
  adminPanel: boolean;
}

export const DEFAULT_PROMPT_FORM: PromptFormState = {
  nicheId: null,
  customNiche: "",
  companyName: "",
  city: "",
  whatsapp: "",
  instagram: "",
  address: "",
  hours: "",
  services: "",
  brandColors: "",
  differential: "",
  goal: "whatsapp",
  style: "cinematografico",
  opening: true,
  heroVideo: false,
  pwa: false,
  adminPanel: false,
};

export const GOALS: Array<{ id: GoalId; label: string; detail: string }> = [
  {
    id: "whatsapp",
    label: "Vender pelo WhatsApp",
    detail:
      "Toda a página conduz para a conversa no WhatsApp: botão de conversão sempre visível (na navbar mobile, bem no canto direito), botões nos cards já com a mensagem pronta citando o produto/serviço escolhido e um botão flutuante discreto que não cobre conteúdo nem atrapalha a leitura.",
  },
  {
    id: "agendar",
    label: "Agendar horário",
    detail:
      "Toda a página conduz para o agendamento: fluxo curto de escolher serviço, profissional (quando houver) e dia/horário preferido, terminando numa mensagem pronta de WhatsApp com tudo preenchido. Deixe claro que a confirmação final é feita pela empresa, sem prometer vaga garantida.",
  },
  {
    id: "delivery",
    label: "Delivery",
    detail:
      "Toda a página conduz para o pedido de delivery: cardápio/catálogo navegável, carrinho com vários itens, quantidades e adicionais, total ao vivo e envio do pedido completo pelo WhatsApp, com campos de nome, endereço de entrega e forma de pagamento.",
  },
  {
    id: "leads",
    label: "Captar leads",
    detail:
      "Toda a página conduz para a captação de contatos qualificados: formulário curto e bem desenhado (nome, WhatsApp, cidade e o que a pessoa procura), com validação amigável, mensagem de sucesso e envio organizado para o WhatsApp da empresa. Nada de formulário longo que espanta o visitante.",
  },
];

export const STYLES: Array<{ id: StyleId; label: string; detail: string }> = [
  {
    id: "cinematografico",
    label: "Cinematográfico escuro",
    detail:
      "Fundo escuro profundo, fotografia grande e dramática, luz de destaque na cor da marca, tipografia forte com respiro generoso e sensação de filme premium do primeiro ao último scroll. Elegante, nunca pesado: contraste alto no texto e áreas de descanso visual entre as seções.",
  },
  {
    id: "claro",
    label: "Claro elegante",
    detail:
      "Fundo claro e arejado, fotografia luminosa, cor da marca usada com precisão nos destaques e nos botões, sombras suaves e muito espaço em branco. Sensação de limpeza, confiança e sofisticação, sem ficar sem graça nem genérico.",
  },
  {
    id: "vibrante",
    label: "Colorido vibrante",
    detail:
      "Cores vivas e apetitosas com energia comercial: cor principal forte, cor de apoio contrastante, fotografia saturada e apetitosa, botões impossíveis de ignorar. Vibrante com disciplina — uma paleta coerente do início ao fim, sem virar carnaval de cores soltas.",
  },
];

interface NicheSpec {
  id: string;
  label: string;
  tagline: string;
  defaultGoal: GoalId;
  promise: string;
  sections: string[];
  conversion: string;
  features: string[];
  palette: string;
  typography: string;
  imagery: string;
  motion: string;
  schemaType: string;
}

export const NICHE_SPECS: NicheSpec[] = [
  {
    id: "farmacia",
    label: "Farmácia",
    tagline: "Ofertas, receita e delivery",
    defaultGoal: "delivery",
    promise:
      "cuidar da saúde do bairro com preço justo, atendimento de confiança e entrega rápida na porta de casa",
    sections: [
      "Hero com a promessa principal, status aberto/fechado ao vivo e dois botões: Pedir pelo WhatsApp e Enviar receita",
      "Barra de confiança: entrega rápida, atendimento farmacêutico e formas de pagamento aceitas",
      "Ofertas da semana: grade de cards com foto do produto, preço de/por e botão Pedir que já monta a mensagem do WhatsApp",
      "Categorias: medicamentos, higiene e beleza, bebê e infantil, vitaminas e suplementos",
      "Enviar receita: explicação em 3 passos de como mandar a foto da receita pelo WhatsApp e receber o orçamento",
      "Serviços na loja (aferição de pressão, testes rápidos, aplicação) — apenas os confirmados; os demais como demonstrativos sinalizados",
      "Como pedir: escolha, chame no WhatsApp, receba em casa",
      "Depoimentos de clientes do bairro, localização com mapa e horários, FAQ (entrega, receita, pagamento)",
    ],
    conversion:
      "pedido e envio de receita pelo WhatsApp, com o item escolhido já escrito na mensagem",
    features: [
      "Carrinho simples de vários itens com total, enviado pelo WhatsApp",
      "Botão Enviar receita que abre o WhatsApp pedindo a foto da receita",
      "Status aberto/fechado calculado pelo horário de funcionamento",
      "Busca rápida nos produtos em oferta",
    ],
    palette:
      "azul-marinho ou verde-saúde profundo como base, branco limpo e um acento quente (âmbar ou coral) só para preço e botão de pedir",
    typography:
      "títulos em fonte geométrica forte e amigável (ex.: Sora ou Manrope ExtraBold) e texto em Inter ou Public Sans, preço sempre em destaque grande",
    imagery:
      "fotografia realista e luminosa de farmácia moderna, prateleiras organizadas e farmacêutico atendendo com sorriso; nada de ilustração genérica de cruz médica",
    motion:
      "cards de oferta revelando em cascata suave, contador de tempo de entrega e marquee discreto com as categorias",
    schemaType: "Pharmacy",
  },
  {
    id: "academia",
    label: "Academia",
    tagline: "Planos e aula grátis",
    defaultGoal: "leads",
    promise:
      "transformar o corpo e a rotina de quem treina, com estrutura completa, professores presentes e ambiente que motiva a não faltar",
    sections: [
      "Hero de impacto com foto de treino real, chamada forte e botão Agendar aula grátis",
      "Modalidades: musculação, funcional, aulas coletivas e o que a academia realmente oferece, em cards com foto",
      "Planos: comparativo claro (mensal, trimestral, anual) com o plano recomendado em destaque e botão de matrícula no WhatsApp",
      "Equipe: foto real de cada professor, nome e especialidade — sem foto gerada de pessoa",
      "Estrutura: galeria dos equipamentos e espaços",
      "Grade de horários das aulas coletivas",
      "Aula experimental grátis: formulário curto nome + WhatsApp + objetivo",
      "Depoimentos de alunos sem inventar números de resultado, localização, horários e FAQ (matrícula, cancelamento, o que levar)",
    ],
    conversion:
      "agendamento da aula experimental grátis e matrícula pelo WhatsApp a partir do plano escolhido",
    features: [
      "Comparativo de planos com destaque visual do recomendado",
      "Formulário de aula grátis que envia nome, WhatsApp e objetivo já formatados",
      "Status aberto/fechado pelo horário de funcionamento",
      "Grade de horários filtrável por modalidade",
    ],
    palette:
      "preto ou grafite profundo com uma cor elétrica da marca (laranja, lima ou vermelho) nos botões e destaques; texto branco de alto contraste",
    typography:
      "títulos condensados e fortes (ex.: Archivo Expanded, Anton ou Oswald) em caixa alta com tracking apertado e texto em Inter",
    imagery:
      "fotografia esportiva realista, luz dramática, pessoas reais treinando com esforço e suor — nada de modelo posando sem treinar",
    motion:
      "reveal forte das seções, contadores animados (alunos, modalidades, anos) só com números reais ou demonstrativos sinalizados e marquee com palavras de treino",
    schemaType: "ExerciseGym",
  },
  {
    id: "hamburgueria",
    label: "Hamburgueria",
    tagline: "Cardápio e combo ao vivo",
    defaultGoal: "delivery",
    promise:
      "o hambúrguer artesanal mais suculento da região, feito na hora e entregue quente, sem o cliente sair de casa",
    sections: [
      "Hero com o burger assinatura em foto gigante e apetitosa, botão Pedir agora",
      "Mais pedidos: cards dos campeões de venda com foto, descrição curta e preço",
      "Cardápio completo por categoria: burgers, combos, acompanhamentos, bebidas e sobremesas",
      "Monte seu combo: escolha do burger, acompanhamento e bebida com preço total atualizando ao vivo",
      "Adicionais e ponto da carne selecionáveis no pedido",
      "Delivery e retirada: área atendida, tempo estimado e formas de pagamento",
      "Promoções da semana e galeria estilo Instagram",
      "Localização, horários e FAQ (entrega, pagamento, tempo)",
    ],
    conversion:
      "pedido completo pelo WhatsApp a partir do cardápio ou do combo montado, com itens, adicionais e total já escritos",
    features: [
      "Carrinho com vários itens, quantidades, adicionais e total ao vivo",
      "Montador de combo interativo com preço em tempo real",
      "Status aberto/fechado pelo horário, com aviso quando a cozinha fecha",
      "Pedido enviado pelo WhatsApp com nome, endereço e pagamento",
    ],
    palette:
      "fundo escuro quente (quase preto amarronzado), âmbar/dourado de queijo derretido e vermelho contido só em selo de promoção",
    typography:
      "títulos pesados e apetitosos (ex.: Archivo Black ou Bricolage Grotesque) e texto em Inter; preço grande e legível",
    imagery:
      "fotografia gastronômica realista de burger com queijo derretendo e vapor, fundo escuro, luz lateral dramática",
    motion:
      "burger da hero com leve flutuação/parallax contido, cards do cardápio revelando em cascata e marquee com os nomes dos burgers",
    schemaType: "Restaurant",
  },
  {
    id: "restaurante",
    label: "Restaurante",
    tagline: "Cardápio e reserva",
    defaultGoal: "agendar",
    promise:
      "uma experiência gastronômica memorável, com pratos autorais, ambiente acolhedor e atendimento que faz o cliente voltar",
    sections: [
      "Hero cinematográfico com o prato assinatura e botão Reservar mesa",
      "Sobre a casa: história, chef e proposta da cozinha, com foto do ambiente",
      "Cardápio por momentos: entradas, pratos principais, sobremesas e bebidas, com descrição que dá água na boca",
      "Menu executivo/almoço e prato do dia quando existirem",
      "Ambiente: galeria do salão, varanda e detalhes",
      "Reserva de mesa: data, horário, número de pessoas e nome, enviada pelo WhatsApp",
      "Eventos e comemorações, depoimentos de clientes",
      "Localização com mapa, horários e FAQ (reserva, estacionamento, pagamento)",
    ],
    conversion:
      "reserva de mesa pelo WhatsApp e consulta ao cardápio completo sem sair da página",
    features: [
      "Formulário de reserva que monta a mensagem completa no WhatsApp",
      "Cardápio navegável por categoria com fotos",
      "Status aberto/fechado pelo horário de funcionamento",
      "Link direto para rota no mapa",
    ],
    palette:
      "tons profundos e quentes (verde-escuro, vinho ou grafite) com dourado fosco e off-white; elegante sem ser frio",
    typography:
      "títulos em serifada editorial elegante (ex.: Fraunces ou Playfair Display) e texto em Inter ou Source Sans",
    imagery:
      "fotografia gastronômica editorial, pratos empratados com luz natural lateral e ambiente real do salão",
    motion:
      "reveal lento e elegante das seções, parallax suave nas fotos grandes e transições de cardápio sem piscar",
    schemaType: "Restaurant",
  },
  {
    id: "pizzaria",
    label: "Pizzaria",
    tagline: "Sabores e meio a meio",
    defaultGoal: "delivery",
    promise:
      "pizza de verdade, massa leve e recheio generoso, saindo do forno direto para a mesa do cliente",
    sections: [
      "Hero com pizza saindo do forno em foto gigante, botão Pedir agora",
      "Sabores mais pedidos com foto, ingredientes e preço por tamanho",
      "Cardápio completo: tradicionais, especiais, doces, bordas recheadas e bebidas",
      "Monte sua pizza: tamanho, até dois sabores (meio a meio), borda e adicionais com preço ao vivo",
      "Promoções e combo família",
      "Delivery: área atendida, tempo estimado e taxa de entrega demonstrativa sinalizada",
      "Galeria e depoimentos",
      "Localização, horários e FAQ",
    ],
    conversion:
      "pedido pelo WhatsApp com tamanho, sabores, borda, adicionais, endereço e total já formatados",
    features: [
      "Montador de pizza meio a meio com preço em tempo real",
      "Carrinho com várias pizzas e bebidas",
      "Status aberto/fechado pelo horário do forno",
      "Pedido completo enviado pelo WhatsApp",
    ],
    palette:
      "vermelho profundo e creme quente com verde manjericão contido; fundo escuro ou claro conforme o estilo escolhido, sempre apetitoso",
    typography:
      "títulos fortes com personalidade (ex.: Bricolage Grotesque ou Archivo) e texto em Inter; preço por tamanho sempre claro",
    imagery:
      "fotografia realista de pizza com queijo puxando, forno ao fundo e ingredientes frescos ao redor",
    motion:
      "reveal apetitoso dos sabores, marquee com os sabores da casa e leve parallax na foto da hero",
    schemaType: "Restaurant",
  },
  {
    id: "acaiteria",
    label: "Açaíteria",
    tagline: "Monte seu açaí",
    defaultGoal: "delivery",
    promise:
      "açaí cremoso e gelado do jeito que o cliente gosta, com adicionais generosos e entrega rápida",
    sections: [
      "Hero com o açaí da casa em foto vibrante e gelada, botão Pedir agora",
      "Tamanhos e formatos vendidos (copo, tigela, garrafa ou litro — respeite o formato regional informado; sem informação, use copo/tigela como demonstrativo sinalizado e deixe fácil de trocar)",
      "Monte seu açaí: base, acompanhamentos e adicionais com preço total ao vivo",
      "Combinações prontas mais pedidas",
      "Delivery: área, tempo e pedido mínimo demonstrativo sinalizado",
      "Programa de fidelidade quando existir, galeria estilo Instagram",
      "Localização, horários e FAQ",
    ],
    conversion:
      "pedido pelo WhatsApp com tamanho, adicionais escolhidos e total já escritos na mensagem",
    features: [
      "Montador de açaí com adicionais e preço em tempo real",
      "Carrinho com vários itens para pedir para a família toda",
      "Status aberto/fechado pelo horário",
      "Pedido completo enviado pelo WhatsApp",
    ],
    palette:
      "roxo açaí profundo com magenta/violeta vibrante e verde-folha contido; fundo escuro faz o roxo brilhar",
    typography:
      "títulos arredondados e energéticos (ex.: Bricolage Grotesque ou Baloo 2 com moderação) e texto em Inter",
    imagery:
      "fotografia realista de açaí cremoso com frutas frescas e granola, gotas de condensação e luz vibrante",
    motion:
      "cards revelando com energia, marquee de adicionais e leve flutuação dos elementos da hero",
    schemaType: "FoodEstablishment",
  },
  {
    id: "salao-de-beleza",
    label: "Salão de beleza",
    tagline: "Serviços e agendamento",
    defaultGoal: "agendar",
    promise:
      "realçar a beleza de cada cliente com técnica, produtos de qualidade e um atendimento que faz ela se sentir em casa",
    sections: [
      "Hero elegante com foto real do salão ou de cliente produzida, botão Agendar horário",
      "Serviços: cabelo, coloração, unhas, sobrancelha, maquiagem e o que o salão oferece, com preço a partir de demonstrativo sinalizado",
      "Profissionais: foto real de cada uma, nome e especialidade — sem foto gerada de pessoa",
      "Antes e depois apenas com fotos reais autorizadas; sem elas, galeria de trabalhos",
      "Pacotes (dia de noiva, formatura, combos) quando existirem",
      "Agendamento: serviço, profissional, dia e horário preferidos pelo WhatsApp",
      "Depoimentos, localização, horários e FAQ (sinal, cancelamento, formas de pagamento)",
    ],
    conversion:
      "agendamento pelo WhatsApp com serviço, profissional e horário preferido já preenchidos",
    features: [
      "Fluxo de agendamento em passos curtos que monta a mensagem final",
      "Cards de serviço com duração estimada e preço a partir de",
      "Status aberto/fechado pelo horário de funcionamento",
      "Galeria de trabalhos com abertura ampliada",
    ],
    palette:
      "preto quente ou nude sofisticado com dourado/rosé da marca; feminino e premium sem cair no rosa genérico",
    typography:
      "títulos em serifada elegante (ex.: Fraunces ou Cormorant Garamond) e texto em Jost ou Inter",
    imagery:
      "fotografia realista e luminosa do salão e das profissionais trabalhando, tons quentes e pele natural",
    motion:
      "reveal suave e elegante, galeria com transições delicadas e hover limpo nos cards de serviço",
    schemaType: "HairSalon",
  },
  {
    id: "barbearia",
    label: "Barbearia",
    tagline: "Corte, barba e planos",
    defaultGoal: "agendar",
    promise:
      "corte e barba impecáveis, ambiente de respeito e horário marcado sem espera, do jeito que o cliente gosta",
    sections: [
      "Hero forte com foto real da barbearia ou de corte sendo feito, botão Agendar horário",
      "Serviços: corte, barba, combo, pigmentação e o que a casa oferece, com preço e duração",
      "Barbeiros: foto real, nome e especialidade de cada um",
      "Planos mensais/assinatura com comparativo quando existirem",
      "Agendamento: serviço, barbeiro, dia e horário pelo WhatsApp",
      "Galeria de cortes e produtos à venda quando houver",
      "Depoimentos, localização, horários e FAQ",
    ],
    conversion:
      "agendamento pelo WhatsApp com serviço, barbeiro e horário já escolhidos",
    features: [
      "Fluxo de agendamento curto que monta a mensagem final",
      "Comparativo de planos mensais quando existirem",
      "Status aberto/fechado pelo horário",
      "Galeria de cortes com abertura ampliada",
    ],
    palette:
      "preto/grafite com dourado ou cobre envelhecido e off-white; masculino, clássico e premium",
    typography:
      "títulos condensados fortes (ex.: Oswald ou Archivo) e texto em Inter; detalhes em fonte mono para preço e horário",
    imagery:
      "fotografia realista de barbearia clássica, navalha, couro e madeira, luz quente e contraste alto",
    motion:
      "reveal firme das seções, marquee com os serviços e hover contido nos cards",
    schemaType: "HairSalon",
  },
  {
    id: "estetica",
    label: "Estética",
    tagline: "Tratamentos e avaliação",
    defaultGoal: "agendar",
    promise:
      "resultados visíveis com segurança, tecnologia e um plano de tratamento pensado para cada pele e cada corpo",
    sections: [
      "Hero sereno e premium com foto real da clínica ou do atendimento, botão Agendar avaliação",
      "Tratamentos faciais e corporais em cards com benefício, sessões indicadas e preço a partir de demonstrativo sinalizado",
      "Como funciona: avaliação, plano personalizado, sessões e manutenção",
      "Resultados antes/depois apenas reais e autorizados, sem promessa milagrosa nem número inventado",
      "Pacotes e condições de pagamento demonstrativas sinalizadas",
      "Especialista responsável: foto real, formação e registro profissional como placeholder sinalizado",
      "FAQ de cuidados antes/depois, depoimentos, localização e horários",
    ],
    conversion:
      "agendamento da avaliação pelo WhatsApp com o tratamento de interesse já citado",
    features: [
      "Agendamento por tratamento com mensagem pronta",
      "Cards de tratamento com benefício e duração da sessão",
      "Status aberto/fechado pelo horário",
      "FAQ expansível sem recarregar a página",
    ],
    palette:
      "nude, areia e dourado suave ou verde-sálvia profundo; calmo, limpo e premium",
    typography:
      "títulos em serifada leve e elegante (ex.: Fraunces ou Cormorant) e texto em Inter ou Jost",
    imagery:
      "fotografia realista e luminosa de clínica de estética, pele natural e ambiente sereno; nada de banco de imagem plastificado",
    motion:
      "reveal lento e suave, parallax delicado nas fotos e transições macias entre tratamentos",
    schemaType: "BeautySalon",
  },
  {
    id: "odontologia",
    label: "Odontologia",
    tagline: "Sorriso e avaliação",
    defaultGoal: "agendar",
    promise:
      "um sorriso saudável e bonito com tecnologia moderna, atendimento sem dor e transparência em cada etapa do tratamento",
    sections: [
      "Hero com sorriso real e natural, chamada de confiança e botão Agendar avaliação",
      "Tratamentos: implantes, ortodontia, clareamento, lentes, próteses e o que a clínica oferece",
      "Tecnologia e conforto: equipamentos, sedação e atendimento humanizado quando existirem",
      "Equipe: foto real de cada dentista, especialidade e CRO como placeholder sinalizado",
      "Antes e depois apenas reais e dentro das normas de publicidade odontológica",
      "Convênios atendidos como placeholder sinalizado quando não informados",
      "Agendamento de avaliação pelo WhatsApp, FAQ (dor, prazo, pagamento, parcelamento)",
      "Localização com mapa e horários",
    ],
    conversion:
      "agendamento da avaliação pelo WhatsApp com o tratamento de interesse já citado",
    features: [
      "Agendamento por tratamento com mensagem pronta",
      "Cards de tratamento com benefício e para quem é indicado",
      "Status aberto/fechado pelo horário da clínica",
      "FAQ expansível respondendo medo de dor e formas de pagamento",
    ],
    palette:
      "azul-petróleo ou azul-clínico profundo com branco limpo e acento dourado ou menta; confiança sem frieza",
    typography:
      "títulos geométricos confiáveis (ex.: Sora ou Manrope) e texto em Inter",
    imagery:
      "fotografia realista de clínica odontológica moderna e sorrisos naturais, luz clara e ambiente acolhedor",
    motion:
      "reveal suave e profissional, contadores só com números reais ou demonstrativos sinalizados",
    schemaType: "Dentist",
  },
  {
    id: "clinica",
    label: "Clínica",
    tagline: "Especialidades e consulta",
    defaultGoal: "agendar",
    promise:
      "cuidado completo com a saúde, especialistas de confiança e agendamento simples, sem fila e sem burocracia",
    sections: [
      "Hero acolhedor com foto real da clínica ou da equipe, botão Agendar consulta",
      "Especialidades atendidas em cards claros",
      "Equipe médica: foto real, especialidade e registro profissional como placeholder sinalizado",
      "Exames e procedimentos realizados na clínica quando existirem",
      "Convênios atendidos como placeholder sinalizado quando não informados",
      "Como agendar em 3 passos e teleconsulta apenas se realmente oferecida",
      "Depoimentos, FAQ, localização com mapa e horários",
    ],
    conversion:
      "agendamento de consulta pelo WhatsApp com especialidade e preferência de dia/horário",
    features: [
      "Agendamento por especialidade com mensagem pronta",
      "Busca rápida de especialidade ou profissional",
      "Status aberto/fechado pelo horário de funcionamento",
      "FAQ expansível sobre convênio, preparo e retorno",
    ],
    palette:
      "azul ou verde-saúde profundo com branco e acento quente contido; sério, limpo e humano",
    typography:
      "títulos geométricos claros (ex.: Manrope ou Sora) e texto em Inter, tamanhos generosos para leitura fácil",
    imagery:
      "fotografia realista de clínica moderna e equipe atendendo com atenção, luz natural",
    motion:
      "reveal calmo das seções e transições suaves na busca de especialidades",
    schemaType: "MedicalClinic",
  },
  {
    id: "pilates",
    label: "Pilates",
    tagline: "Aulas e aula experimental",
    defaultGoal: "agendar",
    promise:
      "força, postura e bem-estar com aulas personalizadas em turmas pequenas, para todas as idades e níveis",
    sections: [
      "Hero sereno com foto real de aula em aparelho, botão Agendar aula experimental",
      "Benefícios: postura, dor nas costas, flexibilidade, fortalecimento e reabilitação quando aplicável",
      "Modalidades: aparelhos, solo, gestantes, idosos e o que o estúdio oferece",
      "Planos por frequência semanal com comparativo",
      "Instrutores: foto real, nome e formação",
      "Horários das turmas e tamanho reduzido das aulas como diferencial",
      "Aula experimental: formulário curto nome + WhatsApp + objetivo",
      "Depoimentos, localização e FAQ (roupa, avaliação inicial, reposição de aula)",
    ],
    conversion:
      "agendamento da aula experimental pelo WhatsApp com objetivo e horário preferido",
    features: [
      "Formulário de aula experimental com mensagem formatada",
      "Comparativo de planos por aulas na semana",
      "Status aberto/fechado pelo horário do estúdio",
      "Grade de horários das turmas",
    ],
    palette:
      "verde-sálvia ou terracota suave com areia e off-white; calmo, natural e premium",
    typography:
      "títulos em serifada leve (ex.: Fraunces) ou geométrica suave (ex.: Manrope) e texto em Inter",
    imagery:
      "fotografia realista e luminosa de estúdio de pilates, aparelhos de madeira e luz natural",
    motion:
      "reveal lento e respirado, parallax suave nas fotos e transições delicadas",
    schemaType: "SportsActivityLocation",
  },
  {
    id: "pet-shop",
    label: "Pet shop",
    tagline: "Banho, tosa e produtos",
    defaultGoal: "agendar",
    promise:
      "cuidado completo para o pet com carinho de verdade: banho, tosa, saúde e os produtos certos para cada fase",
    sections: [
      "Hero alegre com foto real de pet feliz sendo cuidado, botão Agendar banho",
      "Serviços: banho, tosa, hidratação, consulta veterinária e o que a loja oferece, com preço a partir de por porte demonstrativo sinalizado",
      "Produtos em destaque: rações, petiscos e acessórios com pedido pelo WhatsApp",
      "Clube/assinatura de banho quando existir, com comparativo",
      "Agendamento: serviço, porte do pet, dia e horário pelo WhatsApp",
      "Táxi dog e delivery de ração apenas se realmente oferecidos, senão demonstrativos sinalizados",
      "Galeria de pets clientes, depoimentos dos tutores, localização e horários",
    ],
    conversion:
      "agendamento de banho/tosa e pedido de produtos pelo WhatsApp com porte e serviço já citados",
    features: [
      "Agendamento com porte do pet e serviço escolhidos",
      "Cards de produto com botão Pedir e mensagem pronta",
      "Status aberto/fechado pelo horário da loja",
      "Galeria de pets com abertura ampliada",
    ],
    palette:
      "cor alegre da marca (laranja, teal ou amarelo) com fundo claro ou escuro bem contrastado; divertido sem virar infantil",
    typography:
      "títulos arredondados e amigáveis (ex.: Bricolage Grotesque ou Baloo 2 com moderação) e texto em Inter",
    imagery:
      "fotografia realista de cães e gatos felizes no banho e na loja, luz alegre e cores vivas",
    motion:
      "reveal leve e divertido dos cards, marquee de serviços e hover contido",
    schemaType: "PetStore",
  },
  {
    id: "otica",
    label: "Ótica",
    tagline: "Armações e lentes",
    defaultGoal: "whatsapp",
    promise:
      "enxergar bem e com estilo: armações para todos os rostos, lentes de qualidade e atendimento que ajuda a escolher sem pressa",
    sections: [
      "Hero elegante com foto de armações premium, botão Falar no WhatsApp",
      "Coleções: feminino, masculino, infantil, solar e esportivo",
      "Tipos de lente: visão simples, multifocal, antirreflexo, fotossensível, com explicação simples de cada uma",
      "Marcas trabalhadas como placeholder sinalizado quando não informadas",
      "Exame de vista apenas se realmente oferecido, senão demonstrativo sinalizado",
      "Promoções e condições de pagamento demonstrativas sinalizadas",
      "Agendamento de atendimento e envio da receita pelo WhatsApp",
      "Depoimentos, localização, horários e FAQ",
    ],
    conversion:
      "atendimento pelo WhatsApp com a coleção ou lente de interesse já citada e envio da receita",
    features: [
      "Cards de coleção com botão de consulta no WhatsApp",
      "Explicador simples de tipos de lente",
      "Status aberto/fechado pelo horário da loja",
      "Botão Enviar receita pelo WhatsApp",
    ],
    palette:
      "grafite ou azul-marinho profundo com dourado fosco e branco; ótico premium e preciso",
    typography:
      "títulos geométricos refinados (ex.: Sora ou Manrope) e texto em Inter; detalhes técnicos em fonte mono",
    imagery:
      "fotografia realista de armações em vitrine elegante e pessoas usando óculos com estilo, luz de estúdio",
    motion:
      "reveal preciso das coleções, parallax suave nas fotos grandes e hover limpo",
    schemaType: "Store",
  },
  {
    id: "cafeteria",
    label: "Cafeteria",
    tagline: "Cafés e ambiente",
    defaultGoal: "whatsapp",
    promise:
      "café especial feito com técnica, ambiente gostoso para ficar e acompanhamentos que combinam com cada xícara",
    sections: [
      "Hero aconchegante com foto do café sendo servido, botão Ver cardápio",
      "Cardápio: cafés, métodos de preparo, bebidas geladas, comidas e doces",
      "Métodos e grãos: origem e torra quando informados, senão demonstrativos sinalizados",
      "Ambiente: galeria do espaço, wifi e tomadas para trabalhar quando existirem",
      "Grãos e produtos para levar para casa com pedido pelo WhatsApp",
      "Programa de fidelidade quando existir",
      "Localização, horários e FAQ",
    ],
    conversion:
      "pedido pelo WhatsApp e visita à loja, com cardápio completo navegável na página",
    features: [
      "Cardápio por categoria com fotos e preços demonstrativos sinalizados",
      "Status aberto/fechado pelo horário",
      "Pedido de grãos/produtos pelo WhatsApp",
      "Galeria do ambiente com abertura ampliada",
    ],
    palette:
      "marrom café profundo, creme e caramelo; quente, artesanal e elegante",
    typography:
      "títulos em serifada acolhedora (ex.: Fraunces) e texto em Inter; cardápio com preço alinhado e legível",
    imagery:
      "fotografia realista de latte art, vapor subindo e ambiente de cafeteria com madeira e luz quente",
    motion:
      "reveal suave e quente das seções, marquee discreto com os métodos de preparo",
    schemaType: "CafeOrCoffeeShop",
  },
  {
    id: "padaria",
    label: "Padaria",
    tagline: "Fornadas e encomendas",
    defaultGoal: "whatsapp",
    promise:
      "pão quentinho saindo do forno o dia todo, doces feitos na casa e encomendas para deixar qualquer festa mais gostosa",
    sections: [
      "Hero apetitoso com foto de pães saindo do forno, botão Pedir pelo WhatsApp",
      "Horários das fornadas em destaque, para o cliente saber quando sai pão quente",
      "Produtos: pães, bolos, doces, salgados e café da manhã",
      "Encomendas: bolos de festa, kits e cestas, com prazo mínimo demonstrativo sinalizado",
      "Café da manhã e lanches servidos na loja quando existirem",
      "Delivery e retirada com pedido pelo WhatsApp",
      "Depoimentos, localização, horários e FAQ",
    ],
    conversion:
      "pedido e encomenda pelo WhatsApp com produto, quantidade e data já citados",
    features: [
      "Destaque dos horários de fornada com status do dia",
      "Cards de produto com botão Pedir e mensagem pronta",
      "Status aberto/fechado pelo horário da padaria",
      "Formulário curto de encomenda com data e itens",
    ],
    palette:
      "creme quente, marrom trigo e vermelho ou verde contido da marca; artesanal e apetitoso",
    typography:
      "títulos acolhedores com personalidade (ex.: Fraunces ou Bricolage Grotesque) e texto em Inter",
    imagery:
      "fotografia realista de pães dourados, farinha no ar e vitrine cheia, luz quente de manhã",
    motion:
      "reveal apetitoso dos produtos e marquee com os itens da casa",
    schemaType: "Bakery",
  },
  {
    id: "imobiliaria",
    label: "Imobiliária",
    tagline: "Imóveis e simulação",
    defaultGoal: "leads",
    promise:
      "encontrar o imóvel certo sem dor de cabeça, com curadoria de verdade, negociação transparente e acompanhamento até a chave",
    sections: [
      "Hero com imóvel de destaque em foto grande e busca rápida por tipo, bairro e faixa de preço",
      "Imóveis em destaque: cards com foto, preço demonstrativo sinalizado, quartos, vagas e bairro",
      "Lançamentos e oportunidades quando existirem",
      "Simulação de financiamento: valor do imóvel, entrada e prazo com parcela estimada demonstrativa",
      "Anuncie seu imóvel: captação de proprietários com formulário curto",
      "Corretores: foto real, nome e CRECI como placeholder sinalizado",
      "Bairros atendidos, depoimentos de clientes e FAQ (financiamento, documentação, visita)",
      "Contato e localização do escritório",
    ],
    conversion:
      "captação de leads qualificados: visita agendada pelo WhatsApp, simulação enviada e proprietário anunciando o imóvel",
    features: [
      "Busca e filtros de imóveis por tipo, bairro e preço",
      "Simulador de financiamento com parcela estimada ao vivo",
      "Cards de imóvel com botão Agendar visita e mensagem pronta",
      "Formulário de captação para proprietários",
    ],
    palette:
      "azul-marinho ou verde profundo com dourado fosco e branco; confiança e patrimônio",
    typography:
      "títulos geométricos sólidos (ex.: Sora ou Manrope) e texto em Inter; preço grande e claro",
    imagery:
      "fotografia imobiliária realista, fachadas e interiores luminosos com ângulo amplo e luz de fim de tarde",
    motion:
      "reveal elegante dos imóveis, contadores só com números reais ou demonstrativos sinalizados e parallax suave na hero",
    schemaType: "RealEstateAgent",
  },
  {
    id: "advocacia",
    label: "Advocacia",
    tagline: "Áreas e contato sigiloso",
    defaultGoal: "leads",
    promise:
      "defesa dos direitos do cliente com estratégia, sigilo absoluto e comunicação clara em cada etapa do caso",
    sections: [
      "Hero sóbrio e confiante com foto real do escritório ou do advogado, botão Falar com o escritório",
      "Áreas de atuação em cards claros, sem juridiquês",
      "Como funciona o atendimento: primeiro contato, análise do caso, estratégia e acompanhamento",
      "Sobre o advogado/escritório: foto real, formação e OAB como placeholder sinalizado",
      "Dúvidas frequentes educativas, sem aconselhamento jurídico específico e respeitando o Código de Ética da OAB (sem promessa de resultado, sem captação mercantilizada)",
      "Depoimentos apenas se permitidos e reais, senão omitir",
      "Contato sigiloso: formulário curto nome, WhatsApp e área do caso, enviado pelo WhatsApp",
      "Localização e horários de atendimento",
    ],
    conversion:
      "primeiro contato qualificado e sigiloso pelo WhatsApp ou formulário, sem promessa de resultado",
    features: [
      "Formulário de contato sigiloso com área do caso",
      "Cards de áreas de atuação com explicação simples",
      "FAQ educativo expansível",
      "Status de atendimento pelo horário do escritório",
    ],
    palette:
      "azul-marinho ou grafite profundo com dourado fosco e off-white; sobriedade e autoridade",
    typography:
      "títulos em serifada clássica (ex.: Fraunces ou Playfair Display) e texto em Inter ou Source Sans",
    imagery:
      "fotografia realista de escritório elegante, livros e arquitetura clássica, luz controlada; nada de martelo de juiz clichê",
    motion:
      "reveal lento e sóbrio das seções, sem efeitos chamativos",
    schemaType: "LegalService",
  },
  {
    id: "oficina",
    label: "Oficina",
    tagline: "Serviços e orçamento",
    defaultGoal: "agendar",
    promise:
      "o carro do cliente de volta à rua com segurança, orçamento transparente antes de mexer e garantia no serviço",
    sections: [
      "Hero forte com foto real da oficina e carro no elevador, botão Pedir orçamento",
      "Serviços: revisão, freios, suspensão, injeção, elétrica e o que a oficina faz",
      "Orçamento rápido: formulário com modelo do carro, problema e foto enviada pelo WhatsApp",
      "Diferenciais: garantia, peças de qualidade e carro reserva apenas se realmente oferecidos, senão demonstrativos sinalizados",
      "Agendamento de revisão com dia e horário preferidos",
      "Depoimentos de clientes, marcas atendidas e FAQ (prazo, garantia, pagamento)",
      "Localização com mapa e horários; emergência/guincho apenas se existir",
    ],
    conversion:
      "orçamento e agendamento pelo WhatsApp com modelo do carro e problema já descritos",
    features: [
      "Formulário de orçamento que monta a mensagem completa",
      "Cards de serviço com sinais de quando procurar a oficina",
      "Status aberto/fechado pelo horário",
      "Link direto para rota no mapa",
    ],
    palette:
      "grafite/preto com amarelo ou laranja industrial da marca; força e confiança mecânica",
    typography:
      "títulos condensados fortes (ex.: Oswald ou Archivo) e texto em Inter; detalhes técnicos em fonte mono",
    imagery:
      "fotografia realista de oficina organizada, mecânico trabalhando e ferramentas, luz industrial",
    motion:
      "reveal firme das seções, marquee com os serviços e hover contido",
    schemaType: "AutoRepair",
  },
  {
    id: "loja-de-roupas",
    label: "Loja de roupas",
    tagline: "Coleção e vitrine",
    defaultGoal: "whatsapp",
    promise:
      "peças que vestem bem de verdade, novidade toda semana e atendimento que ajuda a montar o look sem sair de casa",
    sections: [
      "Hero de moda com foto da coleção atual e botão Ver novidades",
      "Categorias: feminino, masculino, infantil, acessórios e o que a loja vende",
      "Vitrine de produtos: foto, nome, preço demonstrativo sinalizado e tamanhos",
      "Lookbook com combinações montadas",
      "Como comprar pelo WhatsApp: escolha, confirme tamanho, receba em casa ou retire",
      "Trocas e tamanhos explicados de forma simples",
      "Promoções e galeria estilo Instagram",
      "Localização, horários e FAQ",
    ],
    conversion:
      "compra pelo WhatsApp a partir da peça escolhida, com tamanho e cor já citados na mensagem",
    features: [
      "Vitrine filtrável por categoria e tamanho",
      "Cards de produto com botão Comprar e mensagem pronta",
      "Status aberto/fechado pelo horário da loja",
      "Galeria de looks com abertura ampliada",
    ],
    palette:
      "base neutra sofisticada (off-white ou preto) com a cor da marca nos destaques; a roupa é a estrela, não o fundo",
    typography:
      "títulos fashion editoriais (ex.: Fraunces, Italiana ou Archivo) e texto em Inter ou Jost",
    imagery:
      "fotografia de moda realista, peças em modelo ou cabide com luz de estúdio e fundo limpo",
    motion:
      "reveal elegante da vitrine, marquee com a coleção e hover limpo que mostra a peça sem tremer",
    schemaType: "ClothingStore",
  },
  {
    id: "energia-solar",
    label: "Energia solar",
    tagline: "Simulador de economia",
    defaultGoal: "leads",
    promise:
      "reduzir a conta de luz gerando a própria energia, com projeto bem dimensionado, instalação limpa e retorno claro do investimento",
    sections: [
      "Hero com telhado com painéis em foto realista e chamada de economia sem número inventado, botão Simular economia",
      "Simulador: valor médio da conta de luz gera estimativa de economia e tamanho do sistema, tudo demonstrativo sinalizado",
      "Como funciona em etapas: visita técnica, projeto, homologação, instalação e monitoramento",
      "Kits por faixa de consumo com preço demonstrativo sinalizado e financiamento",
      "Projetos realizados com foto e cidade, apenas reais ou demonstrativos sinalizados",
      "Benefícios: economia, valorização do imóvel, sustentabilidade e garantia dos equipamentos como placeholder sinalizado",
      "FAQ (prazo, homologação, manutenção, dias nublados) e formulário de orçamento com foto da conta de luz pelo WhatsApp",
      "Área de atendimento e contato",
    ],
    conversion:
      "captação de leads qualificados com simulador e orçamento pelo WhatsApp enviando a conta de luz",
    features: [
      "Simulador de economia interativo com resultado ao vivo",
      "Formulário de orçamento com valor da conta e cidade",
      "Comparativo de kits por consumo",
      "FAQ expansível sobre homologação e garantia",
    ],
    palette:
      "azul profundo de céu com amarelo solar vibrante e branco; tecnologia limpa e confiança",
    typography:
      "títulos geométricos modernos (ex.: Sora ou Manrope) e texto em Inter; números do simulador grandes",
    imagery:
      "fotografia realista de painéis solares em telhados residenciais ao pôr do sol e equipe instalando",
    motion:
      "contadores animados de economia no simulador, reveal das etapas e leve parallax na hero",
    schemaType: "LocalBusiness",
  },
  {
    id: "marcenaria",
    label: "Marcenaria",
    tagline: "Sob medida e portfólio",
    defaultGoal: "leads",
    promise:
      "móveis sob medida que aproveitam cada centímetro, com acabamento impecável e prazo cumprido, do projeto à instalação",
    sections: [
      "Hero com ambiente planejado em foto grande e elegante, botão Pedir orçamento",
      "Portfólio por ambiente: cozinhas, closets, quartos, salas e escritórios, com foto real dos projetos",
      "Serviços: móveis planejados, painéis, portas e o que a marcenaria executa",
      "Como funciona: visita e medição, projeto 3D, produção, instalação e garantia como placeholder sinalizado",
      "Materiais e acabamentos trabalhados",
      "Depoimentos de clientes e prazos médios demonstrativos sinalizados",
      "Orçamento: formulário com ambiente, medidas aproximadas e foto do espaço pelo WhatsApp",
      "Área de atendimento, localização da oficina/showroom e horários",
    ],
    conversion:
      "captação de orçamento qualificado pelo WhatsApp com ambiente, medidas e foto do espaço",
    features: [
      "Portfólio filtrável por ambiente com abertura ampliada",
      "Formulário de orçamento que monta a mensagem completa",
      "Etapas do processo em linha do tempo visual",
      "Status de atendimento pelo horário",
    ],
    palette:
      "tons de madeira quente, grafite e off-white com acento dourado ou verde profundo; artesanal e premium",
    typography:
      "títulos em serifada elegante (ex.: Fraunces) ou geométrica sólida (ex.: Sora) e texto em Inter",
    imagery:
      "fotografia realista de ambientes planejados com madeira natural e marcenaria trabalhando na oficina",
    motion:
      "reveal elegante do portfólio, parallax suave nas fotos de ambiente e transições macias",
    schemaType: "HomeAndConstructionBusiness",
  },
];

export function nicheSpecById(id: string | null): NicheSpec | null {
  if (!id) return null;
  return NICHE_SPECS.find((spec) => spec.id === id) ?? null;
}

/** Rótulo do nicho escolhido (ou o texto digitado em "Outro"). */
export function chosenNicheLabel(form: PromptFormState): string {
  if (form.nicheId === "outro") return form.customNiche.trim();
  return nicheSpecById(form.nicheId)?.label ?? "";
}

export function promptTitle(form: PromptFormState): string {
  const niche = chosenNicheLabel(form) || "Negócio local";
  const name = form.companyName.trim();
  return name ? `Site de ${niche} — ${name}` : `Site de ${niche}`;
}

function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function instagramHandle(raw: string): string {
  const value = clean(raw)
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .split(/[/?#\s]/)[0] ?? "";
  return value.startsWith("@") ? value : `@${value}`;
}

/** Número digitado -> dígitos internacionais para o link wa.me. */
function whatsappDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

/**
 * Monta o prompt completo para colar no Claude. Tudo que a pessoa
 * preencheu entra como dado real; o que ficou vazio entra como ordem
 * explícita de placeholder sinalizado, sem inventar nada.
 */
export function buildPrompt(form: PromptFormState): string {
  const spec = nicheSpecById(form.nicheId);
  const niche = chosenNicheLabel(form) || "negócio local";
  const nicheLower = niche.charAt(0).toLowerCase() + niche.slice(1);
  const goal = GOALS.find((g) => g.id === form.goal) ?? GOALS[0];
  const style = STYLES.find((s) => s.id === form.style) ?? STYLES[0];
  if (!goal || !style) return "";

  const name = clean(form.companyName);
  const city = clean(form.city);
  const whatsapp = clean(form.whatsapp);
  const instagram = clean(form.instagram);
  const address = clean(form.address);
  const hours = clean(form.hours);
  const services = form.services.trim();
  const colors = clean(form.brandColors);
  const differential = clean(form.differential);

  const filled: string[] = [`- Nicho: ${niche}`];
  if (name) filled.push(`- Nome da empresa: ${name}`);
  if (city) filled.push(`- Cidade/UF: ${city}`);
  if (whatsapp) filled.push(`- WhatsApp: ${whatsapp}`);
  if (instagram) filled.push(`- Instagram: ${instagramHandle(instagram)}`);
  if (address) filled.push(`- Endereço: ${address}`);
  if (hours) filled.push(`- Horário de funcionamento: ${hours}`);
  if (services) filled.push(`- Principais serviços/produtos: ${services}`);
  if (colors) filled.push(`- Cores da marca: ${colors}`);
  if (differential) filled.push(`- Diferencial da empresa: ${differential}`);

  const missing: string[] = [];
  if (!name) missing.push("nome da empresa");
  if (!city) missing.push("cidade/UF");
  if (!whatsapp) missing.push("WhatsApp");
  if (!instagram) missing.push("Instagram");
  if (!address) missing.push("endereço");
  if (!hours) missing.push("horário de funcionamento");
  if (!services) missing.push("serviços/produtos e preços");
  if (!colors) missing.push("cores da marca");
  if (!differential) missing.push("diferencial da empresa");

  const promise = spec
    ? spec.promise
    : `atender ${city ? `em ${city} ` : ""}com qualidade, confiança e um atendimento que faz o cliente voltar e indicar`;
  const sections = spec
    ? spec.sections
    : [
        "Hero de impacto com a promessa principal do negócio e botão de conversão",
        "Serviços/produtos principais em cards com foto, descrição curta e preço demonstrativo sinalizado",
        "Como funciona o atendimento em 3 passos simples",
        "Sobre a empresa e equipe, com foto real quando houver",
        "Depoimentos de clientes sem inventar avaliações",
        "Localização com mapa, horários e FAQ",
      ];
  const conversion = spec
    ? spec.conversion
    : "contato pelo WhatsApp com a mensagem já preenchida conforme o que o visitante escolheu";
  const features = spec
    ? spec.features
    : [
        "Botões de WhatsApp com mensagem pronta em cada card",
        "Status aberto/fechado pelo horário de funcionamento",
        "Formulário curto com validação amigável",
      ];
  const palette = colors
    ? `as cores reais da marca (${colors}) viram a paleta inteira do design — variáveis de cor no topo do código derivadas delas para fundo, superfícies, texto, botões, destaques e rodapé, com tons derivados coerentes e nenhuma cor residual de outro tema; quem olhar o site reconhece a marca na hora`
    : spec
      ? spec.palette
      : "paleta coerente e premium adequada ao nicho, com uma cor principal, uma de apoio e neutros bem contrastados";
  const typography = spec
    ? spec.typography
    : "pareamento profissional de fontes (título com personalidade + texto limpo e legível), escala tipográfica fluida com clamp()";
  const imagery = spec
    ? spec.imagery
    : "fotografia realista e profissional do ramo, luz bem trabalhada e nada de ilustração genérica";
  const motionExtra = spec
    ? spec.motion
    : "reveal suave das seções e microinterações contidas nos botões";
  const schemaType = spec ? spec.schemaType : "LocalBusiness";

  const lines: string[] = [];
  lines.push(
    `# Crie um site profissional, elegante e cinematográfico para ${name ? `a empresa ${name}` : `um negócio de ${nicheLower}`}${city ? ` em ${city}` : ""}`,
    "",
    "## Seu papel",
    `Você é um designer e desenvolvedor front-end premium, especialista em sites que vendem para negócios locais. Crie o site completo de ${nicheLower} descrito abaixo, com direção de arte de alto padrão, animações de scroll refinadas, tipografia profissional, responsividade total para qualquer tela e funcionalidades reais funcionando — nada de página estática de enfeite. Entregue o código completo, pronto para publicar, com todos os textos em português do Brasil e sem lorem ipsum.`,
    "",
    "## O negócio",
    ...filled,
    `- Promessa que o site precisa transmitir: ${promise}.`,
    `- Objetivo principal do site: ${goal.label.toLowerCase()} — a conversão central é ${conversion}.`,
  );
  if (differential) {
    lines.push(
      `- O diferencial informado (“${differential}”) é o argumento principal do site: ele vira a headline da hero (reescrita com força, sem mudar o sentido), reaparece como selo de confiança perto do botão de conversão e volta na seção de diferenciais. Não trate como texto solto no rodapé.`,
    );
  }
  if (name || city) {
    lines.push(
      `- ${name ? `O nome ${name} aparece na marca da navbar, no título da hero, nos textos (“a ${name}…”), no rodapé e no SEO` : "O nome da empresa (placeholder sinalizado) aparece na marca, na hero, nos textos e no SEO"}${city ? `; ${city} entra nos textos de atendimento, na área atendida e no SEO local, para o cliente da região se reconhecer na página` : ""}.`,
    );
  }
  if (missing.length > 0) {
    lines.push(
      "",
      "### Dados não informados — placeholders obrigatórios",
      `Estes dados não foram informados: ${missing.join(", ")}. NÃO invente nenhum deles. Onde forem necessários, use placeholders claramente sinalizados e fáceis de trocar num único lugar do código (ex.: [NOME DA EMPRESA], [WHATSAPP], [ENDEREÇO], preço “R$ 00,00 — demonstrativo”). Nunca invente telefone, preço real, endereço, horário, avaliação, número de clientes nem prêmio. Preços e itens de exemplo devem estar visivelmente marcados como demonstrativos.`,
    );
  }

  lines.push(
    "",
    "## Objetivo e conversão",
    goal.detail,
    whatsapp && whatsappDigits(whatsapp).length >= 12 && whatsappDigits(whatsapp).length <= 13
      ? `WhatsApp real da empresa: ${whatsapp}. Todos os botões de conversão usam o link https://wa.me/${whatsappDigits(whatsapp)} com mensagem pré-preenchida via ?text=, adaptada a cada botão — por exemplo, o botão principal abre https://wa.me/${whatsappDigits(whatsapp)}?text=${encodeURIComponent(`Olá${name ? `, ${name}` : ""}! Vim pelo site e quero mais informações.`)} e cada card de serviço/produto cita o item escolhido na mensagem. O número também aparece escrito na seção de contato e no rodapé.`
      : whatsapp
        ? `O WhatsApp informado (${whatsapp}) parece incompleto, então NÃO monte link wa.me com ele: deixe o número num único placeholder sinalizado [WHATSAPP] no topo do código, usado por todos os botões com mensagem pré-preenchida, e liste no checklist final que o número precisa ser confirmado.`
        : "O WhatsApp não foi informado: deixe o número num único placeholder sinalizado [WHATSAPP] no topo do código, usado por todos os botões wa.me com mensagem pré-preenchida, para trocar uma vez só.",
    instagram
      ? `Instagram real: ${instagramHandle(instagram)} — linke https://instagram.com/${instagramHandle(instagram).replace(/^@/, "")} no rodapé, na seção de galeria/social e perto do contato, sempre abrindo em nova aba.`
      : "Sem Instagram informado, não invente perfil: deixe o link como placeholder sinalizado ou omita a seção social.",
    "",
    "## Direção de arte",
    `- Estilo visual: ${style.label}. ${style.detail}`,
    `- Paleta: ${palette}.`,
    `- Imagens: ${imagery}. Fundo fotográfico realista e ultraprofissional quando houver foto grande; nada de fundo desenhado com motivos do ramo em linha fina, nada de foto de equipe/loja cortada, com rosto cortado ou texto de arte dentro da imagem. Foto real da empresa e de cada profissional quando existirem; sem foto real, use imagem do ramo sem fingir que é a equipe.`,
    "- Composição com hierarquia clara: uma ideia por seção, respiro generoso, grades de cards iguais e equilibradas em qualquer tela, sem card órfão perdido na última linha.",
    "",
    "## Tipografia profissional",
    `- Pareamento: ${typography}.`,
    "- Escala fluida com clamp() para títulos e textos, altura de linha confortável, contraste garantido em todos os fundos e preços/horários sempre grandes e legíveis no celular.",
    "",
    "## Estrutura do site (nesta ordem)",
    ...sections.map((section, i) => `${i + 1}. ${section}.`),
    `${sections.length + 1}. Rodapé completo: nome da empresa, contato, endereço, horários, Instagram e links rápidos.`,
  );
  if (services) {
    const items = services
      .split(/[,;\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
    lines.push(
      "",
      "### Serviços/produtos reais da empresa viram as seções do site",
      `Estes são os serviços/produtos reais informados: ${services}. Eles não são texto de apoio — são o catálogo do site:`,
      ...(items.length > 1
        ? items.map(
            (item) =>
              `- Card/seção próprio para “${item}”, com foto do ramo, descrição curta e vendedora e botão de conversão citando “${item}” na mensagem do WhatsApp.`,
          )
        : [
            `- Seção de destaque para “${services}”, com foto do ramo, descrição curta e vendedora e botão de conversão citando o item na mensagem do WhatsApp.`,
          ]),
      "Ordene pelo que mais vende, destaque o item principal já na hero ou logo abaixo dela e não invente preço: onde o preço não foi informado, mostre “consultar no WhatsApp” ou preço demonstrativo sinalizado. Serviços típicos do nicho que não foram informados só entram como demonstrativos sinalizados.",
    );
  }

  if (form.opening) {
    lines.push(
      "",
      "## Abertura cinematográfica",
      "Ao abrir, o site começa com uma abertura cinematográfica em tela cheia de verdade (sem bordas pretas nem letterbox): nome da empresa e nicho surgindo com animação elegante sobre foto/vídeo de impacto do ramo, por poucos segundos, com botão discreto para pular. A abertura aparece uma vez por visita, nunca trava a navegação, some sozinha revelando a hero e respeita prefers-reduced-motion (nesse caso, entra direto na hero).",
    );
  }
  if (form.heroVideo) {
    lines.push(
      "",
      "## Vídeo na hero",
      "A hero usa vídeo de fundo em tela cheia do ramo (mudo, em loop, com poster de imagem enquanto carrega), escurecido o suficiente para o título e o botão ficarem perfeitamente legíveis. No celular e em conexão lenta, caia para a imagem poster sem quebrar o layout; respeite prefers-reduced-motion pausando o vídeo.",
    );
  }

  lines.push(
    "",
    "## Animações de scroll e movimento",
    "- Reveal suave das seções e cards conforme entram na tela (fade + leve subida), com cascata curta dentro de cada grade.",
    "- Parallax contido só nas fotos grandes; nada que desloque texto nem cause enjoo.",
    `- Movimento próprio do nicho: ${motionExtra}.`,
    "- Hover limpo e contido: sem inclinar card seguindo o cursor, sem acender cards em sequência durante a rolagem, sem hover preto e sem card invisível sem presença.",
    "- Respeite prefers-reduced-motion desligando animações decorativas, e garanta que nenhum conteúdo dependa de animação para aparecer.",
    "",
    "## Responsivo para qualquer tela (obrigatório)",
    "- Funciona perfeito em celular pequeno (320px), celular grande, celular deitado, tablet em pé e deitado, desktop e tela grande/ultrawide, sem rolagem lateral em nenhum tamanho e sem controle cortado.",
    "- Layout fluido com clamp(), grades que mudam de colunas por breakpoint (1 no celular, 2 no tablet, 3–4 no desktop) e conteúdo com largura máxima no desktop para não esticar de ponta a ponta.",
    "- Navbar mobile só com a marca à esquerda e o botão de conversão bem no canto direito, sem hambúrguer ao lado dele; em telas maiores, links normais de navegação. Status aberto/fechado em texto curto.",
    "- Botões e alvos de toque com pelo menos 44px, área segura respeitada no rodapé do celular e formulário confortável de preencher com o teclado aberto.",
    "",
    "## Funcional de verdade",
    ...features.map((feature) => `- ${feature}.`),
    hours
      ? `- Status aberto/fechado calculado a partir do horário real informado (${hours}), atualizado ao vivo, com texto curto tipo “Aberto agora · fecha às 20h”.`
      : "- Status aberto/fechado calculado a partir de uma configuração de horários fácil de editar no topo do código, com horários placeholder sinalizados enquanto os reais não chegam.",
    address
      ? `- Seção de contato/localização com o endereço real (${address})${city ? `, ${city}` : ""}, botão de rota no mapa abrindo a busca desse endereço e área de atendimento quando fizer sentido. O mesmo endereço volta no rodapé.`
      : "- Localização com endereço placeholder sinalizado e botão de rota pronto para receber o endereço real.",
    hours
      ? `- Horário real (${hours}) visível na seção de contato, no rodapé e alimentando o status aberto/fechado da navbar e da hero.`
      : "- Horários placeholder sinalizados na seção de contato e no rodapé, alimentando o status aberto/fechado a partir da configuração editável.",
    `- SEO local já montado com os dados reais: title “${name || "[NOME DA EMPRESA]"} — ${niche}${city ? ` em ${city}` : ""}”, meta description citando ${name ? `a ${name}` : "a empresa"}, o nicho${city ? ` e ${city}` : ""} e o principal benefício${differential ? ` (“${differential}”)` : ""}, Open Graph para compartilhar no WhatsApp/Instagram, dados estruturados schema.org do tipo ${schemaType} com ${name ? `nome ${name}` : "nome placeholder"}${address ? `, endereço ${address}` : ", endereço placeholder"}${whatsapp ? `, telefone ${whatsapp}` : ", telefone placeholder"}${hours ? ` e horários ${hours}` : " e horários placeholder"}, favicon e textos alternativos nas imagens.`,
    "- Acessibilidade: contraste AA, foco visível, rótulos em todos os campos e botões, navegação por teclado e textos alternativos significativos.",
    "- Performance: imagens otimizadas e com tamanho certo para cada tela, carregamento preguiçoso fora da primeira dobra e nada que trave o celular do cliente.",
  );

  if (form.pwa) {
    lines.push(
      "",
      "## App instalável (PWA)",
      "O site também funciona como aplicativo instalável: manifest com nome, ícones e cor do tema, service worker com cache básico para abrir rápido e tela de instalação amigável no celular, sem prometer loja de aplicativos. A experiência instalada mantém as mesmas funções de pedido/agendamento.",
    );
  }
  if (form.adminPanel) {
    lines.push(
      "",
      "## Painel para editar sem código",
      "Inclua um painel administrativo simples e protegido por senha para a empresa editar produtos/serviços, preços, ofertas, horários e textos principais sem mexer no código, com as alterações refletindo no site. Interface do painel em português, fácil de usar no celular e com confirmação ao salvar.",
    );
  }

  lines.push(
    "",
    "## Regras de conteúdo",
    "- Textos em pt-BR, diretos e vendedores, escritos para o cliente final do bairro — nada de lorem ipsum nem texto genérico de template.",
    "- Não invente avaliação, depoimento com nome real, número de clientes, anos de mercado nem prêmio. Depoimento de exemplo deve estar sinalizado como demonstrativo.",
    "- Uma única paleta coerente do início ao fim, sem cor residual de outro tema, e identidade visual consistente em botões, cards e rodapé.",
    "",
    "## Entrega",
    "Entregue o código completo e organizado, pronto para publicar, e ao final liste: (1) onde trocar cada placeholder sinalizado, (2) como testar o site no celular, tablet e desktop, e (3) um checklist rápido do que conferir antes de divulgar (WhatsApp, horários, preços e endereço). Se algum dado essencial estiver faltando, entregue mesmo assim com os placeholders sinalizados em vez de travar pedindo informação.",
  );

  return lines.join("\n");
}
