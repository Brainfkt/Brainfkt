const revealItems = Array.from(document.querySelectorAll(".reveal"));
const carouselToggle = document.querySelector("[data-carousel-toggle]");
const carouselToggleLabel = document.querySelector("[data-carousel-toggle-label]");
const year = document.querySelector("#year");
const currentDate = document.querySelector("[data-current-date]");
const activeLanguage = document.documentElement.lang;
let carouselsPaused = false;

document.documentElement.classList.add("motion-ready");

function getTranslatedValue(source) {
  return pageTranslations[source] || source;
}

function updateCarouselToggleLabel() {
  if (!carouselToggle || !carouselToggleLabel) return;
  const source = carouselsPaused ? "Resume animations" : "Pause animations";
  const translated = getTranslatedValue(source);
  carouselToggleLabel.textContent = translated;
  carouselToggle.setAttribute("aria-label", translated);
  carouselToggle.setAttribute("aria-pressed", String(carouselsPaused));
}

function updateCurrentDate(language = activeLanguage) {
  if (!currentDate) return;

  const now = new Date();
  const day = String(now.getDate()).padStart(2, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const fullYear = String(now.getFullYear());

  currentDate.textContent = language === "en"
    ? `${month}/${day}/${fullYear}`
    : `${day}/${month}/${fullYear}`;
  currentDate.setAttribute("datetime", `${fullYear}-${month}-${day}`);
}

function setupGlassesReflection() {
  const drawing = document.querySelector(".braille-face");
  if (!drawing) return;

  const original = drawing.textContent;
  const rows = original.split("\n");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Only the solid interiors of the two lenses can change, never the bridge or the hand.
  const lenses = [
    { row: 5, left: [10, 17], right: [20, 26] },
    { row: 6, left: [11, 17], right: [19, 25] },
    { row: 7, left: [13, 15], right: [22, 22] }
  ];
  const frames = [];
  for (let column = 10; column <= 29; column++) {
    const frame = rows.slice();
    for (const { row, left, right } of lenses) {
      const cells = Array.from(rows[row]);
      for (const [offset, shade] of ["⣷", "⡇", "⣾"].entries()) {
        const x = column - (row - 5) - offset;
        if (cells[x] === "⣿" && ((x >= left[0] && x <= left[1]) || (x >= right[0] && x <= right[1]))) {
          cells[x] = shade;
        }
      }
      frame[row] = cells.join("");
    }
    frames.push(frame.join("\n"));
  }

  let timer;
  let index;
  function advance() {
    if (index === frames.length) {
      drawing.textContent = original;
      index = 0;
      timer = window.setTimeout(advance, 10_000);
    } else {
      drawing.textContent = frames[index++];
      timer = window.setTimeout(advance, 30);
    }
  }

  function restart() {
    window.clearTimeout(timer);
    drawing.textContent = original;
    index = 0;
    if (!reducedMotion.matches && !document.hidden) timer = window.setTimeout(advance, 500);
  }

  reducedMotion.addEventListener("change", restart);
  document.addEventListener("visibilitychange", restart);
  restart();
}

setupGlassesReflection();

// Old portfolio bookmarks pointed to sections on the language home page.
function followLegacySectionLink() {
  const target = window.location.hash.slice(1);
  if (!target || !document.getElementById("about")) return;
  const link = Array.from(document.querySelectorAll("[data-navigation-target]"))
    .find(item => item.dataset.navigationTarget === target);
  if (link) window.location.replace(link.pathname + window.location.search);
}

followLegacySectionLink();
window.addEventListener("hashchange", followLegacySectionLink);

function setupReveal() {
  if (!revealItems.length || !("IntersectionObserver" in window)) {
    revealItems.forEach((item) => item.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -10% 0px", threshold: 0.08 }
  );

  revealItems.forEach((item) => observer.observe(item));
}

function setupToolCarousels() {
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const controllers = [];

  const syncControllers = () => {
    controllers.forEach((controller) => controller.updateTarget());
    updateCarouselToggleLabel();
  };

  carouselToggle?.addEventListener("click", () => {
    carouselsPaused = !carouselsPaused;
    syncControllers();
  });

  document.querySelectorAll(".tool-carousel").forEach((carousel) => {
    const track = carousel.querySelector(".tool-carousel-track");
    if (!track || carousel.dataset.ready === "true") return;

    if (track.dataset.cloned !== "true") {
      Array.from(track.children).forEach((item) => {
        const clone = item.cloneNode(true);
        clone.setAttribute("aria-hidden", "true");
        track.appendChild(clone);
      });
      track.dataset.cloned = "true";
    }

    carousel.dataset.ready = "true";
    carousel.tabIndex = 0;
    carousel.setAttribute("role", "group");

    const state = {
      baseSpeed: 0,
      currentSpeed: 0,
      direction: carousel.classList.contains("is-reverse") ? -1 : 1,
      dragging: false,
      focused: false,
      hovered: false,
      hoverSpeed: 0,
      inView: true,
      lastFrame: performance.now(),
      lastPointerX: 0,
      loopWidth: 0,
      offset: 0,
      rafId: null,
      targetSpeed: 0
    };

    const readSeconds = (name, fallback) => {
      const value = getComputedStyle(carousel).getPropertyValue(name).trim();
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
    };

    const normalize = () => {
      if (!state.loopWidth) return;
      while (state.offset < -state.loopWidth) state.offset += state.loopWidth;
      while (state.offset >= 0) state.offset -= state.loopWidth;
    };

    const render = () => {
      track.style.transform = `translate3d(${state.offset}px, 0, 0)`;
    };

    const animate = (timestamp) => {
      const delta = Math.min((timestamp - state.lastFrame) / 1000, 0.05);
      state.lastFrame = timestamp;
      state.currentSpeed += (state.targetSpeed - state.currentSpeed) * Math.min(delta * 8, 1);
      state.offset += state.direction * state.currentSpeed * delta;
      normalize();
      render();

      if (state.targetSpeed === 0 && Math.abs(state.currentSpeed) < 0.05) {
        state.currentSpeed = 0;
        state.rafId = null;
        return;
      }

      state.rafId = window.requestAnimationFrame(animate);
    };

    const ensureAnimation = () => {
      if (state.rafId !== null) return;
      state.lastFrame = performance.now();
      state.rafId = window.requestAnimationFrame(animate);
    };

    const updateTarget = () => {
      const mustStop =
        carouselsPaused ||
        motionQuery.matches ||
        document.hidden ||
        !state.inView ||
        state.focused ||
        state.dragging;
      state.targetSpeed = mustStop ? 0 : state.hovered ? state.hoverSpeed : state.baseSpeed;
      if (state.targetSpeed > 0 || state.currentSpeed > 0) ensureAnimation();
    };

    const measure = () => {
      state.loopWidth = track.scrollWidth / 2;
      state.baseSpeed = state.loopWidth / readSeconds("--duration", 32);
      state.hoverSpeed = state.loopWidth / readSeconds("--hover-duration", 160);
      if (state.offset === 0) state.offset = -state.loopWidth;
      normalize();
      render();
      updateTarget();
    };

    carousel.addEventListener("pointerenter", () => {
      state.hovered = true;
      updateTarget();
    });

    carousel.addEventListener("pointerleave", () => {
      state.hovered = false;
      state.dragging = false;
      carousel.classList.remove("is-dragging");
      updateTarget();
    });

    carousel.addEventListener("focusin", () => {
      state.focused = true;
      updateTarget();
    });

    carousel.addEventListener("focusout", (event) => {
      if (carousel.contains(event.relatedTarget)) return;
      state.focused = false;
      updateTarget();
    });

    carousel.addEventListener(
      "wheel",
      (event) => {
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || Math.abs(event.deltaX) < 1) return;
        event.preventDefault();
        state.offset -= event.deltaX;
        normalize();
        render();
      },
      { passive: false }
    );

    carousel.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      state.offset += event.key === "ArrowLeft" ? 60 : -60;
      normalize();
      render();
    });

    carousel.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      state.dragging = true;
      state.lastPointerX = event.clientX;
      carousel.classList.add("is-dragging");
      carousel.setPointerCapture?.(event.pointerId);
      updateTarget();
    });

    carousel.addEventListener("pointermove", (event) => {
      if (!state.dragging) return;
      const delta = event.clientX - state.lastPointerX;
      state.lastPointerX = event.clientX;
      state.offset += delta;
      normalize();
      render();
    });

    const stopDragging = (event) => {
      state.dragging = false;
      carousel.classList.remove("is-dragging");
      if (carousel.hasPointerCapture?.(event.pointerId)) carousel.releasePointerCapture(event.pointerId);
      updateTarget();
    };

    carousel.addEventListener("pointerup", stopDragging);
    carousel.addEventListener("pointercancel", stopDragging);

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        ([entry]) => {
          state.inView = entry.isIntersecting;
          updateTarget();
        },
        { rootMargin: "180px 0px", threshold: 0.01 }
      );
      observer.observe(carousel);
    }

    if ("ResizeObserver" in window) {
      const resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(track);
    } else {
      window.addEventListener("resize", measure, { passive: true });
    }

    const controller = { updateTarget };
    controllers.push(controller);
    measure();
  });

  document.addEventListener("visibilitychange", syncControllers);
  motionQuery.addEventListener?.("change", syncControllers);
  updateCarouselToggleLabel();
}

function setupYear() {
  if (year) year.textContent = String(new Date().getFullYear());
}

function setupCurrentDate() {
  updateCurrentDate(activeLanguage);
  window.setInterval(() => updateCurrentDate(activeLanguage), 60_000);
}

document.addEventListener("DOMContentLoaded", () => {
  try {
    setupReveal();
  } catch (error) {
    document.documentElement.classList.remove("motion-ready");
    console.error("Reveal setup failed", error);
  }

  const initializers = [
    setupToolCarousels,
    setupYear,
    setupCurrentDate
  ];

  initializers.forEach((initialize) => {
    try {
      initialize();
    } catch (error) {
      console.error(`${initialize.name} failed`, error);
    }
  });

  document.documentElement.classList.add("interactions-ready");
});

const terminalStorageKeys = {
  appearance: "brainfkt-portfolio-appearance",
  tint: "brainfkt-portfolio-tint"
};

const terminalTints = Object.freeze([
  "none",
  "blue",
  "green",
  "orange",
  "purple",
  "red",
  "yellow",
  "pink"
]);

const terminalCommandHotkeys = {
  l: "language",
  a: "appearance",
  t: "tint",
  n: "navigation",
  o: "actions"
};

const terminalSectionIds = [
  "experience",
  "skills",
  "projects",
  "certifications",
  "languages"
];

const terminalExperienceCatalog = [
  {
    role: "Data & BI Consultant",
    shortCompany: "Lemon Data",
    company: "Lemon Data",
    start: "2026-10",
    end: null,
    period: "Oct 2026—Present",
    location: "Strasbourg, France",
    summary: "At Lemon Data, I contribute to the design, development, and modernization of Data & Business Intelligence solutions, from data integration to visualization and reporting.",
    responsibilities: [
      "Design and optimize data models, develop SQL and dbt transformations, and contribute to building scalable and reliable data architectures.",
      "Develop Business Intelligence solutions and interactive dashboards using tools such as Power BI and Superset to transform complex data into actionable insights.",
      "Develop AI agents that query data in natural language while respecting each user’s access rights.",
      "Improve data quality and reliability through automated testing, optimized data pipelines, Git version control, and CI/CD practices.",
      "Support the modernization of traditional BI environments through the adoption of Modern Data Stack technologies and Data Warehouse, Data Lake, and Lakehouse architectures.",
      "Collaborate with business stakeholders to understand requirements, translate business needs into technical solutions, and deliver tailored data projects.",
      "Contribute to technical documentation, knowledge sharing, and continuous improvement of data engineering and analytics practices."
    ],
    tags: [
      "SQL",
      "DBT",
      "TRINO",
      "ICEBERG",
      "DAGSTER",
      "SUPERSET",
      "POWER BI",
      "OPENMETADATA",
      "MCP",
      "CI/CD",
      "LAKEHOUSE",
      "MODERN DATA STACK"
    ]
  },
  {
    role: "Marketing Analyst / Marketing Data Research Analyst",
    shortCompany: "BPAURA",
    company: "Banque Populaire Auvergne Rhone Alpes",
    start: "2024-09",
    end: "2026-09",
    period: "Sep 2024—Sep 2026",
    location: "Lyon, France",
    results: [
      { value: "10", label: "Power BI dashboards", count: 10 },
      { value: ">1M", label: "customers analyzed", scale: ["1k", "10k", "100k", "1M"] }
    ],
    summary: "Customer analytics, segmentation and campaign monitoring for marketing, commercial and CRM teams.",
    responsibilities: [
      "Set up, monitor and optimize commercial campaigns in Adobe Campaign.",
      "Analyze customer populations ranging from thousands to several million records depending on the study scope.",
      "Create around ten Power BI dashboards for commercial steering, customer follow-up, campaigns and equipment.",
      "Automate recurring reporting, including daily monitoring when required by business teams."
    ],
    tags: [
      "SQL",
      "TERADATA",
      "SAS",
      "ALTERYX",
      "ADOBE CAMPAIGN",
      "POWER BI",
      "EXCEL",
      "APPRENTICESHIP / CRM ANALYTICS",
      "BANKING CAMPAIGNS"
    ]
  },
  {
    role: "ETI Management Assistant",
    shortCompany: "DCS",
    company: "DCS EASYWARE",
    start: "2023-11",
    end: "2024-09",
    period: "Nov 2023—Sep 2024",
    location: "Lyon, France",
    results: [{ value: "+50%", label: "BI report usage", isRising: true }],
    summary: "Everwin administration, portfolio reporting and user support for commercial and operational units.",
    responsibilities: [
      "Maintained and improved the reliability of Everwin data used for business and operational tracking.",
      "Produced ad hoc reports and analyses in Excel and Power BI for portfolio monitoring.",
      "Improved existing BI reports through UI/UX adjustments, new indicators and more useful features.",
      "Trained new users and increased average BI report usage frequency by 50%."
    ],
    tags: [
      "EVERWIN",
      "EXCEL",
      "POWER BI",
      "REPORTING",
      "USER TRAINING",
      "FUNCTIONAL ADMINISTRATION",
      "BI ADOPTION"
    ]
  },
  {
    role: "TPE Management Assistant",
    shortCompany: "MS",
    company: "MY SERIGRAPHY",
    start: "2022-05",
    end: "2023-09",
    period: "May 2022—Sep 2023",
    location: "Lyon, France",
    results: [{ value: "3x", label: "faster invoice processing", ratio: [1, 3] }],
    summary: "CRM, order tracking, sales KPIs and internal process structuring in a fast-growing small business.",
    responsibilities: [
      "Tracked customers, orders, quotes, invoices, unpaid items and sales indicators through the CRM.",
      "Structured internal processes around commercial coordination, invoicing and product catalogue updates.",
      "Automated CRM tasks to streamline order processing, customer follow-up and invoice management.",
      "Divided invoice processing time by three through CRM workflow automation."
    ],
    tags: [
      "CRM",
      "SALES KPIS",
      "AUTOMATION",
      "INVOICING",
      "CRM OPERATIONS",
      "PROCESS AUTOMATION"
    ]
  }
];

const terminalEducationCatalog = [
  {
    shortTitle: "BUT GEA",
    title: "BUT Business and Administration Management, GEMA track",
    school: "IUT Lumiere Lyon 2",
    start: "2021-09",
    end: "2024-08",
    period: "2021—2024",
    location: "Lyon, France",
    summary: "Organization management, activity steering, financial analysis, entrepreneurship and business process understanding.",
    tags: ["Management", "Activity steering", "Business processes"]
  },
  {
    shortTitle: "MSc Data",
    title: "Master of Science Manager in Data Marketing, Bac+5",
    school: "INSEEC MSc",
    start: "2024-09",
    end: "2026-09",
    period: "2024—2026",
    location: "Lyon, France",
    summary: "Data management, marketing analytics, CRM, business intelligence, data-driven decision making, Python, Dataiku and applied data projects.",
    tags: ["Data marketing", "CRM", "Business intelligence"]
  }
];

const terminalTimelineEntries = [
  ...terminalExperienceCatalog.map((experience) => ({
    ...experience,
    lane: "Jobs",
    label: experience.shortCompany,
    details: [["Role", experience.role], ["Company", experience.company]]
  })),
  ...terminalEducationCatalog.map((education) => ({
    ...education,
    lane: "Education",
    label: education.shortTitle,
    details: [["Education", education.title], ["School", education.school]]
  }))
];

const terminalEnglishSkillCatalog = {
  hard: {
    label: "DATA & BI",
    rows: [
      ["SQL and querying", "Segment and analyze customer databases"],
      ["Python", "Prepare, analyze and model data"],
      ["Power BI and DAX", "Build operational dashboards"],
      ["Customer segmentation", "Define campaign-ready audiences"],
      ["Campaign analysis", "Measure execution and performance"],
      ["Data modeling", "Structure reliable, reusable data sources"],
      ["Statistical analysis", "Compare populations and test hypotheses"],
      ["Quality control", "Detect inconsistencies before delivery"]
    ]
  },
  soft: {
    label: "COLLABORATION",
    rows: [
      ["Business communication", "Explain an analysis without technical jargon"],
      ["Synthesis", "Surface the finding and expected action"],
      ["User enablement", "Train users on delivered tools"],
      ["Prioritization", "Separate what is useful from what is merely interesting"],
      ["Autonomy", "Lead an analysis from request to presentation"],
      ["Teamwork", "Build with marketing, CRM and sales teams"]
    ]
  },
  mad: {
    label: "PRODUCT",
    rows: [
      ["Rapid prototyping", "Test a use case with a working application"],
      ["Web development", "Deliver interfaces and analytical tools"],
      ["APIs and automation", "Connect data sources and remove manual tasks"],
      ["Local and private tools", "Process sensitive data without external uploads"],
      ["Data visualization", "Make gaps and priorities immediately readable"],
      ["AI tool integration", "Add targeted features to existing workflows"],
      ["3D experiences", "Explore alternative ways to navigate data"]
    ]
  },
  domain: {
    label: "DOMAINS",
    rows: [
      ["CRM and customer lifecycle", "Segmentation, activation and retention"],
      ["Banking marketing", "Campaigns, product holdings and customer tracking"],
      ["Campaign operations", "Targeting, configuration and execution control"],
      ["Sales operations", "Portfolios, orders and invoicing"],
      ["Pricing and revenue", "Elasticity, margin and pricing scenarios"],
      ["Portfolio reporting", "Recurring activity and variance tracking"]
    ]
  },
  delivery: {
    label: "DELIVERY",
    rows: [
      ["KPI framing", "Define the calculation, source and intended use"],
      ["Requirements clarification", "Turn a business question into a feasible analysis"],
      ["Dashboard adoption", "Design, document and train"],
      ["Data quality", "Verify inputs, rules and results"],
      ["Technical documentation", "Make a tool understandable and maintainable"],
      ["User training", "Support onboarding and gather feedback"],
      ["Process automation", "Reduce recurring work and errors"],
      ["Project scoping", "Define the scope, constraints and deliverable"]
    ]
  }
};

const terminalEnglishToolCatalog = [
  ["Data and BI", "SQL", "Query language for databases"],
  ["Data and BI", "Python", "General-purpose language, widely used in data"],
  ["Data and BI", "dbt", "Versioned and tested SQL transformations"],
  ["Data and BI", "Trino", "Distributed SQL engine across sources"],
  ["Data and BI", "Apache Iceberg", "Open table format for data lakes"],
  ["Data and BI", "dlt", "Python library for loading data"],
  ["Data and BI", "Dagster", "Orchestrator built around data assets"],
  ["Data and BI", "Airflow", "Workflow scheduling in Python"],
  ["Data and BI", "PostgreSQL", "Open source relational database"],
  ["Data and BI", "Power BI", "Microsoft BI platform"],
  ["Data and BI", "Superset", "Open source BI platform by Apache"],
  ["Governance", "OpenMetadata", "Data catalog, lineage and quality"],
  ["Governance", "OPA", "Access policy engine (policy as code)"],
  ["Governance", "Keycloak", "Identity management and single sign-on"],
  ["AI", "MCP", "Protocol connecting LLMs to tools and data"],
  ["AI", "AI agents / RAG", "LLMs that take action and rely on sources"],
  ["AI", "Claude Code / Codex", "AI agents for development"],
  ["Data and BI", "DAX", "Power BI calculation language"],
  ["Data and BI", "Tableau", "Interactive data visualization"],
  ["Data and BI", "Qlik", "BI platform with an associative engine"],
  ["Data and BI", "R", "Language dedicated to statistics"],
  ["Data and BI", "Excel", "Spreadsheet for quick analysis and calculations"],
  ["Data and BI", "Teradata", "Data warehouse for large volumes"],
  ["Data and BI", "SAS", "Statistical analysis software"],
  ["Data and BI", "Alteryx", "Low-code data preparation"],
  ["Data and BI", "Dataiku", "Collaborative data science platform"],
  ["Data and BI", "scikit-learn", "Machine learning in Python"],
  ["Data and BI", "XGBoost", "Gradient boosting models"],
  ["Data and BI", "SHAP", "Explanation of model predictions"],
  ["Web and applications", "FastAPI", "Web APIs in Python"],
  ["Web and applications", "Docker", "Applications isolated in containers"],
  ["Web and applications", "GitLab CI", "Automated tests and deployments"],
  ["Web and applications", "React / TypeScript", "Web interfaces with typed components"],
  ["Web and applications", "JavaScript / HTML / CSS", "Core languages of the web"],
  ["Web and applications", "Streamlit", "Data web applications in Python"],
  ["Web and applications", "Dash", "Python web dashboards based on Plotly"],
  ["Web and applications", "Tauri", "Lightweight desktop apps with web and Rust"],
  ["Web and applications", "SQLite / MySQL", "Relational databases, embedded and server"],
  ["Web and applications", "Three.js / WebGL", "3D graphics in the browser"],
  ["Web and applications", "Git", "Code version control"],
  ["Visualization and design", "Plotly", "Interactive charting library"],
  ["Visualization and design", "Figma", "Interface and prototype design"],
  ["CRM and operations", "Adobe Campaign", "Multichannel marketing campaign management"],
  ["CRM and operations", "Everwin", "Project-based ERP"],
  ["Automation", "Whisper", "Open source speech recognition by OpenAI"],
  ["Automation", "GitHub API", "Programmatic access to GitHub data"]
];

const terminalSpanishSkillCatalog = {
  hard: {
    label: "DATOS Y BI",
    rows: [
      ["SQL y consultas", "Segmentar y analizar bases de clientes"],
      ["Python", "Preparar, analizar y modelar datos"],
      ["Power BI y DAX", "Construir dashboards operativos"],
      ["Segmentación de clientes", "Definir audiencias activables en campañas"],
      ["Análisis de campañas", "Medir la ejecución y el rendimiento"],
      ["Modelado de datos", "Estructurar fuentes fiables y reutilizables"],
      ["Análisis estadístico", "Comparar poblaciones y probar hipótesis"],
      ["Control de calidad", "Detectar incoherencias antes de la entrega"]
    ]
  },
  soft: {
    label: "COLABORACION",
    rows: [
      ["Comunicación de negocio", "Explicar un análisis sin jerga técnica"],
      ["Capacidad de síntesis", "Destacar la conclusión y la acción esperada"],
      ["Formación de usuarios", "Formar a los usuarios en las herramientas entregadas"],
      ["Priorización", "Distinguir lo útil de lo simplemente interesante"],
      ["Autonomía", "Llevar un análisis desde la solicitud hasta la presentación"],
      ["Trabajo en equipo", "Construir con los equipos de marketing, CRM y ventas"]
    ]
  },
  mad: {
    label: "PRODUCTO",
    rows: [
      ["Prototipado rápido", "Probar un uso con una aplicación funcional"],
      ["Desarrollo web", "Entregar interfaces y herramientas analíticas"],
      ["API y automatización", "Conectar fuentes y eliminar tareas manuales"],
      ["Herramientas locales y privadas", "Procesar datos sensibles sin envíos externos"],
      ["Visualización de datos", "Hacer visibles de inmediato las diferencias y prioridades"],
      ["Integración de herramientas de IA", "Añadir funciones específicas a workflows existentes"],
      ["Experiencias 3D", "Explorar otras formas de navegar por los datos"]
    ]
  },
  domain: {
    label: "NEGOCIO",
    rows: [
      ["CRM y ciclo de vida del cliente", "Segmentación, activación y retención"],
      ["Marketing bancario", "Campañas, productos contratados y seguimiento de clientes"],
      ["Operaciones de campañas", "Segmentación, configuración y control de ejecución"],
      ["Operaciones comerciales", "Carteras, pedidos y facturación"],
      ["Pricing e ingresos", "Elasticidad, margen y escenarios de precios"],
      ["Informes de cartera", "Seguimiento recurrente de actividad y desviaciones"]
    ]
  },
  delivery: {
    label: "ENTREGA",
    rows: [
      ["Definición de KPI", "Definir el cálculo, la fuente y el uso esperado"],
      ["Clarificación de necesidades", "Convertir una pregunta de negocio en un análisis viable"],
      ["Adopción de dashboards", "Diseñar, documentar y formar"],
      ["Calidad de datos", "Verificar las entradas, las reglas y los resultados"],
      ["Documentación técnica", "Hacer que una herramienta sea comprensible y mantenible"],
      ["Formación de usuarios", "Acompañar la adopción y recoger comentarios"],
      ["Automatización de procesos", "Reducir las tareas recurrentes y los errores"],
      ["Definición del proyecto", "Definir el alcance, las restricciones y el entregable"]
    ]
  }
};

const terminalSpanishToolCatalog = [
  ["Datos y BI", "SQL", "Lenguaje de consulta de bases de datos"],
  ["Datos y BI", "Python", "Lenguaje generalista, muy usado en datos"],
  ["Datos y BI", "dbt", "Transformaciones SQL versionadas y probadas"],
  ["Datos y BI", "Trino", "Motor SQL distribuido y multifuente"],
  ["Datos y BI", "Apache Iceberg", "Formato de tablas abierto para data lakes"],
  ["Datos y BI", "dlt", "Biblioteca de Python para cargar datos"],
  ["Datos y BI", "Dagster", "Orquestador centrado en los datos producidos"],
  ["Datos y BI", "Airflow", "Planificación de workflows en Python"],
  ["Datos y BI", "PostgreSQL", "Base de datos relacional open source"],
  ["Datos y BI", "Power BI", "Plataforma de BI de Microsoft"],
  ["Datos y BI", "Superset", "Plataforma de BI open source de Apache"],
  ["Gobernanza", "OpenMetadata", "Catálogo de datos, linaje y calidad"],
  ["Gobernanza", "OPA", "Motor de reglas de acceso (policy as code)"],
  ["Gobernanza", "Keycloak", "Gestión de identidades e inicio de sesión único"],
  ["IA", "MCP", "Protocolo que conecta los LLM con herramientas y datos"],
  ["IA", "Agentes de IA / RAG", "LLM que actúan y se apoyan en fuentes"],
  ["IA", "Claude Code / Codex", "Agentes de IA para el desarrollo"],
  ["Datos y BI", "DAX", "Lenguaje de cálculo de Power BI"],
  ["Datos y BI", "Tableau", "Visualización de datos interactiva"],
  ["Datos y BI", "Qlik", "Plataforma de BI con motor asociativo"],
  ["Datos y BI", "R", "Lenguaje dedicado a la estadística"],
  ["Datos y BI", "Excel", "Hoja de cálculo para análisis rápidos"],
  ["Datos y BI", "Teradata", "Almacén de datos para grandes volúmenes"],
  ["Datos y BI", "SAS", "Software de análisis estadístico"],
  ["Datos y BI", "Alteryx", "Preparación de datos en low-code"],
  ["Datos y BI", "Dataiku", "Plataforma colaborativa de data science"],
  ["Datos y BI", "scikit-learn", "Machine learning en Python"],
  ["Datos y BI", "XGBoost", "Modelos de gradient boosting"],
  ["Datos y BI", "SHAP", "Explicación de las predicciones de un modelo"],
  ["Web y aplicaciones", "FastAPI", "Creación de API web en Python"],
  ["Web y aplicaciones", "Docker", "Aplicaciones aisladas en contenedores"],
  ["Web y aplicaciones", "GitLab CI", "Pruebas y despliegues automatizados"],
  ["Web y aplicaciones", "React / TypeScript", "Interfaces web con componentes tipados"],
  ["Web y aplicaciones", "JavaScript / HTML / CSS", "Lenguajes básicos de la web"],
  ["Web y aplicaciones", "Streamlit", "Aplicaciones web de datos en Python"],
  ["Web y aplicaciones", "Dash", "Dashboards web en Python basados en Plotly"],
  ["Web y aplicaciones", "Tauri", "Aplicaciones de escritorio ligeras, web y Rust"],
  ["Web y aplicaciones", "SQLite / MySQL", "Bases relacionales, embebida y de servidor"],
  ["Web y aplicaciones", "Three.js / WebGL", "Gráficos 3D en el navegador"],
  ["Web y aplicaciones", "Git", "Control de versiones del código"],
  ["Visualización y diseño", "Plotly", "Biblioteca de gráficos interactivos"],
  ["Visualización y diseño", "Figma", "Diseño de interfaces y prototipos"],
  ["CRM y operaciones", "Adobe Campaign", "Gestión de campañas de marketing multicanal"],
  ["CRM y operaciones", "Everwin", "ERP de gestión por proyectos"],
  ["Automatización", "Whisper", "Reconocimiento de voz open source de OpenAI"],
  ["Automatización", "GitHub API", "Acceso programático a los datos de GitHub"]
];

const terminalFrenchSkillCatalog = {
  hard: {
    label: "DATA & BI",
    rows: [
      ["SQL et requêtage", "Segmenter et analyser des bases clients"],
      ["Python", "Préparer, analyser et modéliser des données"],
      ["Power BI et DAX", "Construire des tableaux de bord opérationnels"],
      ["Segmentation client", "Définir des populations activables en campagne"],
      ["Analyse de campagnes", "Mesurer l’exécution et la performance"],
      ["Modélisation de données", "Structurer des sources fiables et réutilisables"],
      ["Analyse statistique", "Comparer des populations et tester des hypotheses"],
      ["Controle qualité", "Détecter les incohérences avant diffusion"]
    ]
  },
  soft: {
    label: "COLLABORATION",
    rows: [
      ["Communication métier", "Expliquer une analyse sans jargon technique"],
      ["Esprit de synthese", "Faire ressortir le constat et l’action attendue"],
      ["Pédagogie", "Former les utilisateurs aux outils livrés"],
      ["Priorisation", "Distinguer l’utile du simplement intéressant"],
      ["Autonomie", "Mener une analyse de la demande à la restitution"],
      ["Travail en équipe", "Construire avec les équipes marketing, CRM et commerciales"]
    ]
  },
  mad: {
    label: "PRODUIT",
    rows: [
      ["Prototypage rapide", "Tester un usage avec une application fonctionnelle"],
      ["Développement web", "Livrer des interfaces et outils analytiques"],
      ["API et automatisation", "Relier des sources et supprimer des tâches manuelles"],
      ["Outils locaux et privés", "Traiter les données sensibles sans envoi externe"],
      ["Visualisation de données", "Rendre les écarts et priorités immédiatement lisibles"],
      ["Intégration d’outils IA", "Ajouter des fonctions ciblées à des workflows existants"],
      ["Expériences 3D", "Explorer d’autres formes de navigation dans les données"]
    ]
  },
  domain: {
    label: "MÉTIERS",
    rows: [
      ["CRM et cycle de vie client", "Segmentation, activation et rétention"],
      ["Marketing bancaire", "Campagnes, équipement et suivi client"],
      ["Opérations de campagnes", "Ciblage, paramétrage et controle d’exécution"],
      ["Opérations commerciales", "Portefeuille, commandes et facturation"],
      ["Pricing et revenu", "Élasticité, marge et scénarios de prix"],
      ["Reporting de portefeuille", "Suivi régulier de l’activité et des écarts"]
    ]
  },
  delivery: {
    label: "LIVRAISON",
    rows: [
      ["Cadrage des KPI", "Définir le calcul, la source et l’usage attendu"],
      ["Clarification du besoin", "Transformer une question métier en analyse réalisable"],
      ["Adoption des tableaux de bord", "Concevoir, documenter et former"],
      ["Qualité des données", "Vérifier les entrées, les regles et les résultats"],
      ["Documentation technique", "Rendre un outil compréhensible et maintenable"],
      ["Formation utilisateurs", "Accompagner la prise en main et recueillir les retours"],
      ["Automatisation des processus", "Réduire les opérations répétitives et les erreurs"],
      ["Cadrage de projet", "Définir le périmetre, les contraintes et le livrable"]
    ]
  }
};

const terminalFrenchToolCatalog = [
  ["Data et BI", "SQL", "Langage de requête des bases de données"],
  ["Data et BI", "Python", "Langage généraliste, très utilisé en data"],
  ["Data et BI", "dbt", "Transformations SQL versionnées et testées"],
  ["Data et BI", "Trino", "Moteur SQL distribué, multi-sources"],
  ["Data et BI", "Apache Iceberg", "Format de tables ouvert pour data lakes"],
  ["Data et BI", "dlt", "Bibliothèque Python de chargement de données"],
  ["Data et BI", "Dagster", "Orchestrateur centré sur les jeux de données"],
  ["Data et BI", "Airflow", "Planification de workflows en Python"],
  ["Data et BI", "PostgreSQL", "Base de données relationnelle open source"],
  ["Data et BI", "Power BI", "Plateforme BI de Microsoft"],
  ["Data et BI", "Superset", "Plateforme BI open source d’Apache"],
  ["Gouvernance", "OpenMetadata", "Catalogue de données, lignage et qualité"],
  ["Gouvernance", "OPA", "Moteur de règles d’accès (policy as code)"],
  ["Gouvernance", "Keycloak", "Gestion des identités et connexion unique"],
  ["IA", "MCP", "Protocole reliant les LLM aux outils et données"],
  ["IA", "Agents IA / RAG", "LLM qui agissent et s’appuient sur des sources"],
  ["IA", "Claude Code / Codex", "Agents IA pour le développement"],
  ["Data et BI", "DAX", "Langage de calcul de Power BI"],
  ["Data et BI", "Tableau", "Visualisation de données interactive"],
  ["Data et BI", "Qlik", "Plateforme BI à moteur associatif"],
  ["Data et BI", "R", "Langage dédié aux statistiques"],
  ["Data et BI", "Excel", "Tableur, analyses et calculs rapides"],
  ["Data et BI", "Teradata", "Entrepôt de données pour grands volumes"],
  ["Data et BI", "SAS", "Logiciel d’analyse statistique"],
  ["Data et BI", "Alteryx", "Préparation de données en low-code"],
  ["Data et BI", "Dataiku", "Plateforme de data science collaborative"],
  ["Data et BI", "scikit-learn", "Machine learning en Python"],
  ["Data et BI", "XGBoost", "Modèles par gradient boosting"],
  ["Data et BI", "SHAP", "Explication des prédictions d’un modèle"],
  ["Web et applications", "FastAPI", "Création d’API web en Python"],
  ["Web et applications", "Docker", "Applications isolées dans des conteneurs"],
  ["Web et applications", "GitLab CI", "Tests et déploiements automatisés"],
  ["Web et applications", "React / TypeScript", "Interfaces web en composants typés"],
  ["Web et applications", "JavaScript / HTML / CSS", "Langages de base du web"],
  ["Web et applications", "Streamlit", "Applications web data en Python"],
  ["Web et applications", "Dash", "Dashboards web en Python, basés sur Plotly"],
  ["Web et applications", "Tauri", "Applications de bureau légères, web et Rust"],
  ["Web et applications", "SQLite / MySQL", "Bases relationnelles, embarquée et serveur"],
  ["Web et applications", "Three.js / WebGL", "Graphismes 3D dans le navigateur"],
  ["Web et applications", "Git", "Gestion de versions du code"],
  ["Visualisation et design", "Plotly", "Bibliothèque de graphiques interactifs"],
  ["Visualisation et design", "Figma", "Conception d’interfaces et de prototypes"],
  ["CRM et opérations", "Adobe Campaign", "Gestion de campagnes marketing multicanales"],
  ["CRM et opérations", "Everwin", "ERP de gestion à l’affaire"],
  ["Automatisation", "Whisper", "Reconnaissance vocale open source d’OpenAI"],
  ["Automatisation", "GitHub API", "Accès programmé aux données de GitHub"]
];

function terminalGetSkillCatalog() {
  if (activeLanguage === "fr") return terminalFrenchSkillCatalog;
  if (activeLanguage === "es") return terminalSpanishSkillCatalog;
  return terminalEnglishSkillCatalog;
}

function terminalGetToolCatalog() {
  if (activeLanguage === "fr") return terminalFrenchToolCatalog;
  if (activeLanguage === "es") return terminalSpanishToolCatalog;
  return terminalEnglishToolCatalog;
}

const terminalSkillsPageSize = 5;
const terminalSkillLoaders = {
  hard: {
    frames: ["⠋⠋⠋⠋", "⠙⠙⠙⠙", "⠹⠹⠹⠹", "⠸⠸⠸⠸", "⠼⠼⠼⠼", "⠴⠴⠴⠴", "⠦⠦⠦⠦", "⠧⠧⠧⠧", "⠇⠇⠇⠇", "⠏⠏⠏⠏"],
    interval: 80
  },
  soft: {
    frames: ["⠁⠂⠄⡀", "⠂⠄⡀⢀", "⠄⡀⢀⠠", "⡀⢀⠠⠐", "⢀⠠⠐⠈", "⠠⠐⠈⠁", "⠐⠈⠁⠂", "⠈⠁⠂⠄"],
    interval: 100
  },
  mad: {
    frames: ["⠋⠉⠙⠚", "⠉⠙⠚⠒", "⠙⠚⠒⠂", "⠚⠒⠂⠂", "⠒⠂⠂⠒", "⠂⠂⠒⠲", "⠂⠒⠲⠴", "⠒⠲⠴⠤", "⠲⠴⠤⠄", "⠴⠤⠄⠋", "⠤⠄⠋⠉", "⠄⠋⠉⠙"],
    interval: 80
  },
  domain: {
    frames: ["⢌⣉⢎⣉", "⣉⡱⣉⡱", "⣉⢎⣉⢎", "⡱⣉⡱⣉", "⢎⣉⢎⣉", "⣉⡱⣉⡱", "⣉⢎⣉⢎", "⡱⣉⡱⣉", "⢎⣉⢎⣉", "⣉⡱⣉⡱", "⣉⢎⣉⢎", "⡱⣉⡱⣉", "⢎⣉⢎⣉", "⣉⡱⣉⡱", "⣉⢎⣉⢎", "⡱⣉⡱⣉"],
    interval: 80
  },
  delivery: {
    frames: ["⢁⠂⠔⠈", "⠂⠌⡠⠐", "⠄⡐⢀⠡", "⡈⠠⠀⢂", "⠐⢀⠁⠄", "⠠⠁⠊⡀", "⢁⠂⠔⠈", "⠂⠌⡠⠐", "⠄⡐⢀⠡", "⡈⠠⠀⢂", "⠐⢀⠁⠄", "⠠⠁⠊⡀"],
    interval: 100
  }
};

let terminalActiveMenu = null;
let terminalLastCommandTrigger = null;
let terminalTimelineIndex = 0;
let terminalSkillsCategory = "hard";
let terminalSkillsPage = 1;
let terminalSkillsLoadTimer = null;
let terminalSkillsLoaderTimer = null;

function terminalReadStorage(key, fallback) {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function terminalWriteStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The interface remains fully usable when storage is unavailable.
  }
}

function terminalSetChecked(selector, value, attribute) {
  document.querySelectorAll(selector).forEach((item) => {
    item.setAttribute("aria-checked", String(item.getAttribute(attribute) === value));
  });
}

function terminalUpdateThemeColor() {
  window.requestAnimationFrame(() => {
    const background = window.getComputedStyle(document.body).backgroundColor;
    document.querySelector("meta[name='theme-color']")?.setAttribute("content", background);
  });
}

function terminalSupportsDynamicFavicon() {
  const userAgent = window.navigator.userAgent;
  const isSafari = window.navigator.vendor === "Apple Computer, Inc."
    && /Safari/i.test(userAgent)
    && !/(CriOS|FxiOS|EdgiOS|OPiOS)/i.test(userAgent);

  return !isSafari;
}

function terminalUpdateFavicon(tint) {
  if (!terminalSupportsDynamicFavicon()) return;

  const nextTint = terminalTints.includes(tint) ? tint : "none";

  document.querySelectorAll("[data-dynamic-favicon]").forEach((favicon) => {
    const size = favicon.dataset.dynamicFavicon;
    const replacement = favicon.cloneNode(false);

    replacement.setAttribute("href", `/assets/favicon-${nextTint}-${size}.png`);
    favicon.replaceWith(replacement);
  });
}

function terminalApplyAppearance(choice, shouldPersist = true) {
  const supported = ["system", "light", "dark"];
  const nextChoice = supported.includes(choice) ? choice : "system";
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = nextChoice === "system" ? (prefersDark ? "dark" : "light") : nextChoice;

  document.documentElement.dataset.appearance = nextChoice;
  document.documentElement.dataset.theme = resolved;
  terminalSetChecked("[data-appearance-choice]", nextChoice, "data-appearance-choice");
  terminalUpdateThemeColor();

  if (shouldPersist) terminalWriteStorage(terminalStorageKeys.appearance, nextChoice);
}

function terminalApplyTint(choice, shouldPersist = true) {
  const nextChoice = terminalTints.includes(choice) ? choice : "none";

  document.documentElement.dataset.tint = nextChoice;
  terminalSetChecked("[data-tint-choice]", nextChoice, "data-tint-choice");
  terminalUpdateFavicon(nextChoice);
  terminalUpdateThemeColor();

  if (shouldPersist) terminalWriteStorage(terminalStorageKeys.tint, nextChoice);
}

// On small screens, a page opens on its own content: the shared introduction
// (portrait, about, keywords and links) stays just above, one scroll away.
function terminalSkipIntroduction() {
  // The languages page is too short to fill a screen on its own.
  const section = document.querySelector("#main-content > [data-section-anchor]:not(#languages)");
  const [navigation] = performance.getEntriesByType("navigation");
  // Going back or reloading keeps the position restored by the browser.
  if (!section || window.location.hash || (navigation && navigation.type !== "navigate")) return;
  if (!window.matchMedia("(max-width: 560px)").matches) return;

  const align = () => {
    const bar = document.querySelector("[data-command-bar]").getBoundingClientRect();
    const line = Number.parseFloat(getComputedStyle(document.body).lineHeight);
    const top = window.scrollY + section.getBoundingClientRect().top - bar.bottom - line;
    window.scrollTo({ top, behavior: "instant" });
    return window.scrollY;
  };
  const position = align();
  // The web font can move the content: align again unless the visitor has scrolled.
  document.fonts?.ready.then(() => {
    if (Math.abs(window.scrollY - position) < 2) align();
  });
}

function terminalMeasureCommandBar() {
  const bar = document.querySelector("[data-command-bar]");
  if (!bar) return;
  document.documentElement.style.setProperty("--command-bar-height", `${Math.ceil(bar.getBoundingClientRect().height)}px`);
  if (terminalActiveMenu) terminalPositionMenu(terminalActiveMenu);
}

function terminalPositionMenu(name) {
  const bar = document.querySelector("[data-command-bar]");
  const trigger = terminalLastCommandTrigger
    || document.querySelector(`[data-command-button="${name}"]`);
  const menu = document.querySelector(`[data-command-menu="${name}"]`);
  if (!bar || !trigger || !menu || menu.hidden) return;

  const barRect = bar.getBoundingClientRect();
  const triggerRect = trigger.getBoundingClientRect();
  const gutter = Number.parseFloat(window.getComputedStyle(document.body).fontSize) || 16;
  const menuWidth = menu.getBoundingClientRect().width;
  const maximumLeft = Math.max(gutter, window.innerWidth - menuWidth - gutter);
  const left = Math.min(Math.max(triggerRect.left, gutter), maximumLeft);
  const top = trigger.closest("[data-command-bar]")
    ? barRect.bottom
    : triggerRect.bottom;

  menu.style.setProperty("--menu-left", `${Math.round(left)}px`);
  menu.style.setProperty("--menu-top", `${Math.ceil(top)}px`);
}

function terminalCloseMenu(restoreFocus = false) {
  if (!terminalActiveMenu) return;

  const menu = document.querySelector(`[data-command-menu="${terminalActiveMenu}"]`);
  const triggers = document.querySelectorAll(`[data-command-button="${terminalActiveMenu}"]`);
  if (menu) menu.hidden = true;
  triggers.forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));

  const focusTarget = terminalLastCommandTrigger;
  terminalActiveMenu = null;
  terminalLastCommandTrigger = null;

  if (restoreFocus && focusTarget) {
    window.requestAnimationFrame(() => focusTarget.focus());
  }
}

function terminalOpenMenu(name, sourceTrigger = null) {
  const trigger = sourceTrigger
    || document.querySelector(`[data-command-button="${name}"]`);
  const menu = document.querySelector(`[data-command-menu="${name}"]`);
  if (!trigger || !menu) return;

  if (terminalActiveMenu === name) {
    if (terminalLastCommandTrigger === trigger) {
      terminalCloseMenu(true);
      return;
    }

    terminalLastCommandTrigger?.setAttribute("aria-expanded", "false");
    terminalLastCommandTrigger = trigger;
    trigger.setAttribute("aria-expanded", "true");
    terminalPositionMenu(name);
    return;
  }

  terminalCloseMenu(false);
  terminalActiveMenu = name;
  terminalLastCommandTrigger = trigger;
  trigger.setAttribute("aria-expanded", "true");
  menu.hidden = false;
  terminalPositionMenu(name);

  const current = menu.querySelector('[aria-checked="true"], [aria-current]') || menu.querySelector("[data-menu-item]");
  window.requestAnimationFrame(() => current?.focus());
}

function terminalGetMenuItems(menu) {
  return Array.from(menu.querySelectorAll("[data-menu-item]")).filter((item) => !item.hidden);
}

function terminalHandleMenuKeyboard(event) {
  const menu = event.currentTarget;
  const items = terminalGetMenuItems(menu);
  if (!items.length) return;

  const currentIndex = Math.max(0, items.indexOf(document.activeElement));
  let nextIndex = currentIndex;

  if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = (currentIndex + 1) % items.length;
  else if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + items.length) % items.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = items.length - 1;
  else if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    terminalCloseMenu(true);
    return;
  } else {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  items[nextIndex].focus();
}

function terminalSetAccordion(toggle, expanded) {
  const contentId = toggle.getAttribute("aria-controls");
  const content = contentId ? document.getElementById(contentId) : null;
  if (!content) return;

  toggle.setAttribute("aria-expanded", String(expanded));
  content.hidden = !expanded;
  const icon = toggle.querySelector(".accordion-icon");
  if (icon) icon.textContent = expanded ? "▾" : "▸";
}

function terminalGetFocusableElements() {
  const selector = [
    "a[href]",
    "button:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
    "tr[tabindex='0']"
  ].join(",");

  return Array.from(document.querySelectorAll(selector)).filter((element) => {
    if (element.closest("[hidden]")) return false;
    return element.getClientRects().length > 0;
  });
}

function terminalMoveGlobalFocus(direction) {
  const elements = terminalGetFocusableElements();
  if (!elements.length) return;

  const currentIndex = elements.indexOf(document.activeElement);
  const startIndex = currentIndex < 0 ? (direction > 0 ? -1 : 0) : currentIndex;
  const nextIndex = (startIndex + direction + elements.length) % elements.length;
  elements[nextIndex].focus();
}

function terminalGetNavigationShortcutNumber(event) {
  const codeMatch = /^Digit([1-5])$/.exec(event.code);
  const keyMatch = /^([1-5])$/.exec(event.key);
  const shortcut = codeMatch?.[1] || keyMatch?.[1];
  return shortcut ? Number(shortcut) : null;
}

function terminalCreateResults(results) {
  const create = (className, text = "") => {
    const element = document.createElement("span");
    element.className = className;
    element.textContent = text;
    return element;
  };
  const createUnits = (length, modifier = "") =>
    Array.from({ length }, () => create(`result-unit ${modifier}`.trim()));

  const list = document.createElement("div");
  list.className = "results";
  results.forEach(({ value, label, count, scale, ratio, isRising }) => {
    const item = document.createElement("p");
    item.className = "result";
    item.append(
      create("result-value", getTranslatedValue(value)),
      create("result-label", getTranslatedValue(label))
    );

    let marks = [];
    if (count) marks = createUnits(count);
    else if (scale) marks = scale.map((step) => create("result-step", step));
    else if (ratio) marks = [...createUnits(ratio[0], "is-before"), create("result-arrow", "→"), ...createUnits(ratio[1])];
    else if (isRising) marks = [create("result-rise")];

    if (marks.length) {
      const chart = create("result-chart");
      chart.setAttribute("aria-hidden", "true");
      chart.append(...marks);
      item.append(chart);
    }
    list.append(item);
  });
  return list;
}

function terminalRenderTimelineDetail(entry) {
  const detail = document.querySelector("[data-experience-detail]");
  if (!detail) return;

  const metadata = document.createElement("dl");
  metadata.className = "experience-detail-meta";

  [
    ...entry.details,
    ["Period", entry.period],
    ["Location", entry.location]
  ].forEach(([label, value]) => {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = getTranslatedValue(label);
    description.textContent = getTranslatedValue(value);
    row.append(term, description);
    metadata.append(row);
  });

  const summary = document.createElement("p");
  summary.className = "experience-detail-summary";
  summary.textContent = getTranslatedValue(entry.summary);
  detail.replaceChildren(metadata, summary);
  if (entry.results) detail.prepend(terminalCreateResults(entry.results));

  if (entry.responsibilities) {
    const responsibilities = document.createElement("ul");
    responsibilities.className = "experience-detail-list";
    entry.responsibilities.forEach((responsibility) => {
      const item = document.createElement("li");
      item.textContent = getTranslatedValue(responsibility);
      responsibilities.append(item);
    });
    detail.append(responsibilities);
  }

  const tags = document.createElement("p");
  tags.className = "tag-row experience-detail-tags";
  tags.setAttribute("data-no-translate", "");
  tags.textContent = entry.tags.map((tag) => getTranslatedValue(tag).toUpperCase()).join(" · ");
  detail.append(tags);
}

const terminalTimelineStart = 2021;
const terminalTimelineLead = 1.25;
const terminalTimelineLocations = [
  { text: "Lyon", start: "2021-09", end: "2026-09" },
  { text: "Strasbourg", start: "2026-10", end: null }
];

function terminalGetTimelineYear(value, isEnd = false) {
  const [year, month] = value.split("-").map(Number);
  return year + (month - (isEnd ? 0 : 1)) / 12;
}

function terminalRenderTimeline(root) {
  const today = new Date();
  const now = today.getFullYear() + (today.getMonth() + today.getDate() / 31) / 12;
  const span = now + terminalTimelineLead - terminalTimelineStart;
  const toPercent = (years) => `${(years / span) * 100}%`;
  const getPosition = (year) => toPercent(year - terminalTimelineStart);

  const createBar = (tagName, { start, end }, text) => {
    const bar = document.createElement(tagName);
    const label = document.createElement("span");
    const startYear = terminalGetTimelineYear(start);
    const endYear = end ? terminalGetTimelineYear(end, true) : now + terminalTimelineLead;
    label.className = "timeline-label";
    label.textContent = getTranslatedValue(text);
    bar.className = end ? "timeline-bar" : "timeline-bar timeline-bar-current";
    bar.style.left = getPosition(startYear);
    bar.style.width = toPercent(endYear - startYear);
    bar.append(label);
    return bar;
  };

  const createLane = (title, rows) => {
    const lane = document.createElement("section");
    const heading = document.createElement("h3");
    heading.textContent = getTranslatedValue(title);
    lane.append(heading);
    rows.forEach((bars) => {
      const row = document.createElement("div");
      row.className = "timeline-row";
      row.append(...bars);
      lane.append(row);
    });
    return lane;
  };

  const createEntryBars = (lane) => terminalTimelineEntries.flatMap((entry, index) => {
    if (entry.lane !== lane) return [];
    const bar = createBar("button", entry, entry.label);
    bar.type = "button";
    bar.dataset.timelineIndex = String(index);
    bar.setAttribute(
      "aria-label",
      [...entry.details.map(([, value]) => value), entry.period].map(getTranslatedValue).join(", ")
    );
    return [bar];
  });

  const marker = document.createElement("div");
  const markerLabel = document.createElement("span");
  marker.className = "timeline-now";
  marker.style.left = getPosition(now);
  marker.setAttribute("aria-hidden", "true");
  markerLabel.textContent = getTranslatedValue("now");
  marker.append(markerLabel);

  const axis = document.createElement("div");
  axis.className = "timeline-axis";
  axis.setAttribute("aria-hidden", "true");
  for (let year = terminalTimelineStart; year <= Math.ceil(now); year += 1) {
    const tick = document.createElement("span");
    tick.style.left = getPosition(year);
    tick.textContent = String(year);
    axis.append(tick);
  }

  root.replaceChildren(
    marker,
    createLane("Location", [terminalTimelineLocations.map((item) => createBar("span", item, item.text))]),
    createLane("Education", [createEntryBars("Education")]),
    createLane("Jobs", createEntryBars("Jobs").map((bar) => [bar])),
    axis
  );

  root.querySelectorAll(".timeline-bar:not(.timeline-bar-current)").forEach((bar) => {
    bar.classList.toggle("timeline-bar-outside", bar.firstElementChild.offsetWidth > bar.clientWidth);
  });

  const scroller = root.closest("[data-timeline-scroll]");
  scroller.scrollLeft = scroller.scrollWidth;
}

function terminalSelectTimelineEntry(index, shouldFocus = false) {
  const entry = terminalTimelineEntries[index];
  if (!entry) return;

  terminalTimelineIndex = index;
  document.querySelectorAll("[data-timeline-index]").forEach((bar) => {
    const isSelected = Number(bar.dataset.timelineIndex) === index;
    bar.tabIndex = isSelected ? 0 : -1;
    bar.setAttribute("aria-pressed", String(isSelected));
    if (isSelected && shouldFocus) bar.focus();
  });
  terminalRenderTimelineDetail(entry);
}

function terminalSetupTimeline() {
  const root = document.querySelector("[data-timeline]");
  if (!root || root.dataset.timelineReady === "true") return;

  root.dataset.timelineReady = "true";
  terminalRenderTimeline(root);
  terminalSelectTimelineEntry(terminalTimelineIndex);

  root.addEventListener("click", (event) => {
    const bar = event.target.closest("[data-timeline-index]");
    if (bar) terminalSelectTimelineEntry(Number(bar.dataset.timelineIndex), true);
  });

  root.addEventListener("keydown", (event) => {
    const bar = event.target.closest("[data-timeline-index]");
    if (!bar) return;

    // Up and down follow the rows, left and right follow time.
    const bars = Array.from(root.querySelectorAll("[data-timeline-index]"));
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const getStart = (item) => terminalTimelineEntries[item.dataset.timelineIndex].start;
      bars.sort((first, second) => getStart(first).localeCompare(getStart(second)));
    }
    const currentIndex = bars.indexOf(bar);
    let nextIndex = currentIndex;

    if (event.key === "ArrowDown" || event.key === "ArrowRight") nextIndex = Math.min(currentIndex + 1, bars.length - 1);
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") nextIndex = Math.max(currentIndex - 1, 0);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = bars.length - 1;
    else return;

    event.preventDefault();
    event.stopPropagation();
    terminalSelectTimelineEntry(Number(bars[nextIndex].dataset.timelineIndex), true);
  });
}

function terminalStopSkillsLoader() {
  if (terminalSkillsLoadTimer) {
    window.clearTimeout(terminalSkillsLoadTimer);
    terminalSkillsLoadTimer = null;
  }

  if (terminalSkillsLoaderTimer) {
    window.clearInterval(terminalSkillsLoaderTimer);
    terminalSkillsLoaderTimer = null;
  }
}

function terminalGetSkillQueryDelay() {
  if (Math.random() < 0.1) return 4000;
  return 100 + Math.floor(Math.random() * 3801);
}

function terminalFormatSkillQueryElapsed(elapsedMilliseconds) {
  const seconds = (elapsedMilliseconds / 1000).toFixed(1).replace(/\.0$/, "");
  return `(${seconds}s)`;
}

function terminalFormatPageTitle(page, totalPages) {
  return `[${getTranslatedValue("Page")} ${page} ${getTranslatedValue("of")} ${totalPages}]`;
}

function terminalUpdateDatabasePager(scope, page, totalPages, totalRecords, startIndex, endIndex) {
  const pageTitle = document.querySelector(`[data-${scope}-page-title]`);
  const range = document.querySelector(`[data-${scope}-range]`);
  const previous = document.querySelector(`[data-${scope}-prev]`);
  const next = document.querySelector(`[data-${scope}-next]`);

  if (pageTitle) pageTitle.textContent = terminalFormatPageTitle(page, totalPages);
  if (range) {
    range.textContent = totalRecords
      ? `${startIndex + 1}–${endIndex} / ${totalRecords} ${getTranslatedValue("records")}`
      : `0 / 0 ${getTranslatedValue("records")}`;
  }

  if (previous) {
    const isDisabled = page <= 1;
    previous.disabled = isDisabled;
    previous.setAttribute("aria-disabled", String(isDisabled));
    previous.setAttribute("aria-label", getTranslatedValue("Previous page"));
    previous.querySelector(".action-label").textContent = getTranslatedValue("Prev");
  }

  if (next) {
    const isDisabled = page >= totalPages;
    next.disabled = isDisabled;
    next.setAttribute("aria-disabled", String(isDisabled));
    next.setAttribute("aria-label", getTranslatedValue("Next page"));
    next.querySelector(".action-label").textContent = getTranslatedValue("Next");
  }
}

function terminalRenderSkillTable(categoryKey) {
  const category = terminalGetSkillCatalog()[categoryKey];
  const body = document.querySelector("[data-skills-table-body]");
  const panel = document.querySelector("[data-skills-results]");
  const loading = document.querySelector("[data-skills-loading]");
  const tableWrap = document.querySelector("[data-skills-table-wrap]");
  const title = document.querySelector("[data-skill-dataset-title]");
  if (!category || !body || !panel || !loading || !tableWrap || !title) return;

  const totalPages = Math.max(1, Math.ceil(category.rows.length / terminalSkillsPageSize));
  terminalSkillsPage = Math.min(Math.max(terminalSkillsPage, 1), totalPages);
  const startIndex = (terminalSkillsPage - 1) * terminalSkillsPageSize;
  const endIndex = Math.min(startIndex + terminalSkillsPageSize, category.rows.length);
  const fragment = document.createDocumentFragment();
  category.rows.slice(startIndex, endIndex).forEach((row) => {
    const tableRow = document.createElement("tr");
    tableRow.tabIndex = 0;

    row.slice(0, 2).forEach((cell) => {
      const tableCell = document.createElement("td");
      tableCell.textContent = getTranslatedValue(cell);
      tableRow.append(tableCell);
    });

    fragment.append(tableRow);
  });

  body.replaceChildren(fragment);
  title.textContent = getTranslatedValue(category.label);
  terminalUpdateDatabasePager(
    "skills",
    terminalSkillsPage,
    totalPages,
    category.rows.length,
    startIndex,
    endIndex
  );
  panel.setAttribute("aria-labelledby", `skill-tab-${categoryKey}`);
  panel.setAttribute("aria-busy", "false");
  loading.hidden = true;
  tableWrap.hidden = false;
}

function terminalSelectSkillCategory(categoryKey, showLoading = true) {
  const category = terminalGetSkillCatalog()[categoryKey];
  const panel = document.querySelector("[data-skills-results]");
  const loading = document.querySelector("[data-skills-loading]");
  const tableWrap = document.querySelector("[data-skills-table-wrap]");
  const title = document.querySelector("[data-skill-dataset-title]");
  const loaderGlyph = document.querySelector("[data-skills-loader-glyph]");
  const loaderElapsed = document.querySelector("[data-skills-loader-elapsed]");
  const loader = terminalSkillLoaders[categoryKey];
  if (!category || !panel || !loading || !tableWrap || !title || !loaderGlyph || !loaderElapsed || !loader) return;

  terminalSkillsCategory = categoryKey;
  terminalSkillsPage = 1;
  document.querySelectorAll("[data-skill-category]").forEach((button) => {
    const isSelected = button.dataset.skillCategory === categoryKey;
    button.setAttribute("aria-selected", String(isSelected));
    button.tabIndex = isSelected ? 0 : -1;
  });

  terminalStopSkillsLoader();
  title.textContent = getTranslatedValue(category.label);
  panel.setAttribute("aria-labelledby", `skill-tab-${categoryKey}`);
  panel.setAttribute("aria-busy", "true");
  tableWrap.hidden = true;
  loading.hidden = false;

  const shouldReduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const delay = showLoading ? terminalGetSkillQueryDelay() : 0;
  if (!delay) {
    terminalRenderSkillTable(categoryKey);
    return;
  }

  let loaderIndex = 0;
  const startedAt = performance.now();
  loaderGlyph.textContent = loader.frames[loaderIndex];
  loaderElapsed.textContent = "(0s)";
  terminalSkillsLoaderTimer = window.setInterval(() => {
    if (!shouldReduceMotion) {
      loaderIndex = (loaderIndex + 1) % loader.frames.length;
      loaderGlyph.textContent = loader.frames[loaderIndex];
    }
    loaderElapsed.textContent = terminalFormatSkillQueryElapsed(performance.now() - startedAt);
  }, loader.interval);

  terminalSkillsLoadTimer = window.setTimeout(() => {
    terminalStopSkillsLoader();
    terminalRenderSkillTable(categoryKey);
  }, delay);
}

function terminalSetupSkillsDatabase() {
  const drawerPanel = document.querySelector("[data-skills-drawer-panel]");
  const drawerToggle = document.querySelector("[data-skills-drawer-toggle]");
  const categoryButtons = Array.from(document.querySelectorAll("[data-skill-category]"));
  const previous = document.querySelector("[data-skills-prev]");
  const next = document.querySelector("[data-skills-next]");
  if (!drawerPanel || !drawerToggle || !categoryButtons.length || !previous || !next) return;


  const setDrawerExpanded = (expanded) => {
    drawerToggle.setAttribute("aria-expanded", String(expanded));
    drawerToggle.setAttribute(
      "aria-label",
      getTranslatedValue(expanded ? "Collapse skill types" : "Expand skill types")
    );
    drawerToggle.textContent = expanded ? "⭠" : "⭢";
    drawerPanel.hidden = !expanded;
  };

  setDrawerExpanded(false);

  drawerToggle.addEventListener("click", () => {
    setDrawerExpanded(drawerToggle.getAttribute("aria-expanded") !== "true");
  });

  categoryButtons.forEach((button) => {
    button.addEventListener("click", (event) => {
      const category = button.dataset.skillCategory;
      if (!category) return;
      if (category !== terminalSkillsCategory) terminalSelectSkillCategory(category, true);
      if (event.detail > 0) setDrawerExpanded(false);
    });

    button.addEventListener("keydown", (event) => {
      const currentIndex = categoryButtons.indexOf(button);
      let nextIndex = currentIndex;

      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        nextIndex = (currentIndex + 1) % categoryButtons.length;
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        nextIndex = (currentIndex - 1 + categoryButtons.length) % categoryButtons.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = categoryButtons.length - 1;
      } else {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      categoryButtons[nextIndex].focus();
      categoryButtons[nextIndex].click();
    });
  });

  previous.addEventListener("click", () => {
    if (terminalSkillsPage <= 1) return;
    terminalSkillsPage -= 1;
    terminalRenderSkillTable(terminalSkillsCategory);
  });

  next.addEventListener("click", () => {
    const category = terminalGetSkillCatalog()[terminalSkillsCategory];
    const totalPages = category ? Math.max(1, Math.ceil(category.rows.length / terminalSkillsPageSize)) : 1;
    if (terminalSkillsPage >= totalPages) return;
    terminalSkillsPage += 1;
    terminalRenderSkillTable(terminalSkillsCategory);
  });

  terminalSelectSkillCategory(terminalSkillsCategory, true);
}

const terminalStackFlow = [
  ["Ingestion", ["dlt", "Alteryx"]],
  ["Storage", ["Apache Iceberg", "PostgreSQL", "Teradata"]],
  ["Processing", ["Trino", "dbt", "SQL", "Python"]],
  ["Reporting", ["Power BI", "DAX", "Superset", "Tableau", "Qlik", "Excel"]]
];
const terminalStackCross = [
  ["Orchestration", ["Dagster", "Airflow"]],
  ["Governance", ["OpenMetadata", "OPA", "Keycloak"]],
  ["AI", ["AI agents / RAG", "MCP"]]
];
const terminalStackAround = [
  ["Analysis", ["R", "SAS", "Dataiku", "scikit-learn", "XGBoost", "SHAP", "Plotly"]],
  ["Development", ["Git", "GitLab CI", "Docker", "FastAPI", "Claude Code / Codex"]],
  ["Applications", ["React / TypeScript", "JavaScript / HTML / CSS", "Streamlit", "Dash", "Tauri", "SQLite / MySQL", "Three.js / WebGL", "Figma"]],
  ["Business", ["Adobe Campaign", "Everwin", "Whisper", "GitHub API"]]
];

function terminalSetupStack() {
  const platform = document.querySelector('[data-stack="platform"]');
  const around = document.querySelector('[data-stack="around"]');
  const detail = document.querySelector("[data-stack-detail]");
  if (!platform || !around || !detail) return;

  // The three catalogs list the same tools in the same order.
  const catalog = terminalGetToolCatalog();
  const createTool = (name) => {
    const index = terminalEnglishToolCatalog.findIndex(([, tool]) => tool === name);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stack-tool";
    button.dataset.stackTool = String(index);
    button.textContent = catalog[index][1];
    return button;
  };
  const createGroup = (className, [title, tools]) => {
    const group = document.createElement("section");
    const heading = document.createElement("h3");
    const list = document.createElement("div");
    group.className = className;
    list.className = "stack-tools";
    heading.textContent = getTranslatedValue(title);
    list.append(...tools.map(createTool));
    group.append(heading, list);
    return group;
  };

  const flow = document.createElement("div");
  flow.className = "stack-flow";
  flow.append(...terminalStackFlow.map((group) => createGroup("stack-step", group)));
  platform.replaceChildren(flow, ...terminalStackCross.map((group) => createGroup("stack-layer", group)));
  around.replaceChildren(...terminalStackAround.map((group) => createGroup("stack-layer", group)));

  const tools = Array.from(document.querySelectorAll("[data-stack-tool]"));
  // Nothing is selected at first, and a second click clears the selection.
  const update = (active, isSelected) => {
    tools.forEach((tool) => {
      tool.tabIndex = tool === active ? 0 : -1;
      tool.setAttribute("aria-pressed", String(isSelected && tool === active));
    });
    detail.hidden = !isSelected;
    if (!isSelected) return;

    const [, name, usage] = catalog[active.dataset.stackTool];
    const title = document.createElement("strong");
    title.textContent = name;
    detail.replaceChildren(title, ` ${usage}`);
  };

  tools.forEach((tool) => {
    tool.addEventListener("click", () => update(tool, tool.getAttribute("aria-pressed") !== "true"));
    tool.addEventListener("keydown", (event) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      const next = tools[Math.min(Math.max(tools.indexOf(tool) + step, 0), tools.length - 1)];
      update(next, true);
      next.focus();
    });
  });
  update(tools[0], false);
}

function terminalSetupChat() {
  const root = document.querySelector("[data-chat]");
  // The conversation is hidden on small screens.
  if (window.matchMedia("(max-width: 560px)").matches) return;
  // Without animation, the whole conversation simply stays on screen.
  if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const messages = Array.from(root.querySelectorAll("p"), (paragraph) => {
    const prompt = paragraph.querySelector(".chat-prompt");
    // Keep the links: a message is a list of texts, each with its optional link.
    const parts = [];
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (prompt.contains(node)) continue;
      parts.push({ text: node.textContent, link: node.parentElement.closest("a") });
    }
    parts[0].text = parts[0].text.trimStart();
    return {
      prompt: prompt.textContent,
      parts,
      length: parts.reduce((total, part) => total + part.text.length, 0),
      isVisitor: paragraph.hasAttribute("data-chat-visitor"),
      language: paragraph.lang
    };
  });
  const hints = window.matchMedia("(pointer: coarse)").matches
    ? { fr: "touchez pour répondre", en: "tap to reply" }
    : { fr: "cliquez pour répondre", en: "click to reply" };

  const log = document.createElement("div");
  const caret = document.createElement("span");
  log.className = "chat-log";
  log.setAttribute("aria-hidden", "true");
  log.tabIndex = -1;
  caret.className = "chat-caret";
  root.append(log);
  root.classList.add("is-live");

  const wait = (duration) => new Promise((resolve) => window.setTimeout(resolve, duration));
  // Resolves when the visitor clicks, or by itself if they only want to watch.
  let answer = null;
  const waitForVisitor = (duration) => new Promise((resolve) => {
    const timer = window.setTimeout(() => answer(), duration);
    answer = () => {
      window.clearTimeout(timer);
      answer = null;
      resolve();
    };
  });
  const pause = async (duration) => {
    caret.classList.add("is-blinking");
    await wait(duration);
    caret.classList.remove("is-blinking");
  };

  // Returns the function that shows the first characters of the message.
  const addLine = ({ prompt, parts, isVisitor }) => {
    const line = document.createElement("p");
    const label = document.createElement("span");
    const elements = parts.map(({ link }) => {
      const element = link ? link.cloneNode(false) : document.createElement("span");
      if (link) element.tabIndex = -1;
      return element;
    });
    label.className = "chat-prompt";
    label.textContent = prompt;
    line.classList.toggle("is-visitor", isVisitor);
    line.append(label, " ", ...elements, caret);
    log.append(line);
    log.scrollTop = log.scrollHeight;
    return (length) => {
      let remaining = length;
      parts.forEach(({ text }, index) => {
        elements[index].textContent = text.slice(0, Math.max(remaining, 0));
        remaining -= text.length;
      });
      log.scrollTop = log.scrollHeight;
    };
  };

  const writeMessage = async (message) => {
    const show = addLine(message);
    await pause(600);
    for (let length = 1; length <= message.length; length += 1) {
      show(length);
      await wait(25 + Math.random() * 40);
    }
  };

  const writeReply = async (message) => {
    const show = addLine(message);
    const hint = document.createElement("span");
    hint.className = "chat-hint";
    hint.textContent = ` ▸ ${hints[message.language]}`;
    caret.after(hint);
    caret.classList.add("is-blinking");
    await waitForVisitor(6000);
    hint.remove();
    caret.classList.remove("is-blinking");

    // Uneven rhythm, with a short hesitation after a word or a punctuation mark.
    const text = message.parts.map((part) => part.text).join("");
    for (let length = 1; length <= text.length; length += 1) {
      show(length);
      const character = text[length - 1];
      const hesitation = /[.,?!]/.test(character) ? 180 : character === " " ? 50 : 0;
      await wait(30 + Math.random() * 60 + Math.random() * hesitation);
    }
  };

  const handleKey = (event) => {
    if (terminalActiveMenu || event.ctrlKey || event.metaKey || event.altKey) return;
    const isTextKey = event.key.length === 1 || event.key === "Enter" || event.key === "Backspace";
    if (!isTextKey) return;
    if ((event.key === " " || event.key === "Enter") && event.target.closest("a, button")) return;
    if (!answer) return;
    event.preventDefault();
    answer();
  };
  const handleClick = (event) => {
    if (!event.target.closest("a")) answer?.();
  };

  const run = async () => {
    document.addEventListener("keydown", handleKey);
    root.addEventListener("click", handleClick);
    for (const message of messages) {
      await (message.isVisitor ? writeReply(message) : writeMessage(message));
      await pause(500);
    }
    // The conversation is over: give the keyboard back to the page.
    document.removeEventListener("keydown", handleKey);
    root.removeEventListener("click", handleClick);
    root.classList.add("is-over");
    caret.classList.add("is-blinking");
  };
  run();
}

function terminalSetupCertificatePreviews() {
  const tiles = Array.from(document.querySelectorAll("[data-certificate-previews]"));
  const viewer = document.getElementById("certificate-viewer");
  if (!tiles.length || !viewer) return;

  let rotationTimer = 0;

  const openViewer = (title, sources) => {
    const image = document.createElement("img");
    let sourceIndex = 0;

    const showSource = () => {
      image.src = sources[sourceIndex];
      image.alt = sources.length > 1 ? `${title} ${sourceIndex + 1}/${sources.length}` : title;
    };

    image.decoding = "async";
    showSource();
    viewer.setAttribute("aria-label", getTranslatedValue("Certificate preview"));
    viewer.replaceChildren(image);
    viewer.showModal();

    if (sources.length > 1) {
      rotationTimer = window.setInterval(() => {
        sourceIndex = (sourceIndex + 1) % sources.length;
        showSource();
      }, 2500);
    }
  };

  tiles.forEach((tile) => {
    const sources = tile.dataset.certificatePreviews.split("|");
    const image = tile.querySelector("img");
    // The color version is only downloaded when it is about to be shown.
    const loadColor = () => {
      if (image.hasAttribute("src")) return;
      image.addEventListener("load", () => image.classList.add("is-loaded"), { once: true });
      image.src = sources[0];
    };

    tile.addEventListener("pointerenter", loadColor);
    tile.addEventListener("focus", loadColor);
    tile.addEventListener("click", () => {
      openViewer(tile.querySelector(".certificate-title").textContent.trim(), sources);
    });
  });

  viewer.addEventListener("click", () => viewer.close());
  viewer.addEventListener("close", () => {
    window.clearInterval(rotationTimer);
    viewer.replaceChildren();
  });
}

function terminalSetupProjectRepositoryLoaders() {
  const links = Array.from(document.querySelectorAll("a.project-repo-button-public"));

  links.forEach((link) => {
    const actions = link.closest(".project-combobox-actions");
    if (!actions) return;

    const progress = document.createElement("div");
    const fill = document.createElement("div");
    progress.className = "project-repo-progress";
    progress.hidden = true;
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-valuemin", "0");
    progress.setAttribute("aria-valuemax", "100");
    progress.setAttribute("aria-valuenow", "0");
    progress.setAttribute("aria-hidden", "true");
    fill.className = "project-repo-progress-fill";
    progress.append(fill);
    actions.append(progress);

    let busy = false;

    const resetRepositoryLoader = () => {
      busy = false;
      fill.style.width = "0%";
      progress.setAttribute("aria-valuenow", "0");
      progress.setAttribute("aria-hidden", "true");
      progress.hidden = true;
      link.removeAttribute("aria-busy");
    };

    window.addEventListener("pageshow", resetRepositoryLoader);

    link.addEventListener("click", (event) => {
      event.preventDefault();
      if (busy) return;

      busy = true;
      const destination = link.href;
      progress.hidden = false;
      progress.removeAttribute("aria-hidden");
      progress.setAttribute("aria-label", getTranslatedValue("Opening repository"));
      link.setAttribute("aria-busy", "true");

      let currentProgress = 0;

      const setProgress = (value) => {
        currentProgress = Math.max(0, Math.min(100, value));
        fill.style.width = `${currentProgress}%`;
        progress.setAttribute("aria-valuenow", String(Math.round(currentProgress)));
      };

      const openRepository = () => {
        window.location.assign(destination);
      };

      const startFastProgress = () => {
        const startedAt = performance.now();
        const duration = 2000;
        const startValue = currentProgress;

        const update = (timestamp) => {
          const ratio = Math.min(1, (timestamp - startedAt) / duration);
          const value = startValue + ((100 - startValue) * ratio);
          setProgress(value);

          if (ratio < 1) {
            window.requestAnimationFrame(update);
            return;
          }

          openRepository();
        };

        window.requestAnimationFrame(update);
      };

      const randomBetween = (minimum, maximum) => (
        minimum + (Math.random() * (maximum - minimum))
      );
      const slowPhaseDuration = 3000;
      const slowPhaseEndsAt = performance.now() + slowPhaseDuration;
      let slowPhaseActive = true;

      const scheduleSlowMotion = () => {
        if (!slowPhaseActive || currentProgress >= 46) return;

        const pause = randomBetween(110, 380);
        window.setTimeout(() => {
          if (!slowPhaseActive) return;

          const remaining = slowPhaseEndsAt - performance.now();
          if (remaining <= 120) return;

          const increment = Math.min(
            46 - currentProgress,
            randomBetween(2, 7),
          );
          const target = currentProgress + increment;
          const isAbruptJump = Math.random() < 0.46;

          if (isAbruptJump) {
            setProgress(target);
            scheduleSlowMotion();
            return;
          }

          const startedAt = performance.now();
          const duration = Math.min(randomBetween(160, 420), remaining - 40);
          const startValue = currentProgress;

          const accelerate = (timestamp) => {
            if (!slowPhaseActive) return;

            const ratio = Math.min(1, (timestamp - startedAt) / duration);
            const acceleratedRatio = ratio * ratio;
            setProgress(startValue + ((target - startValue) * acceleratedRatio));

            if (ratio < 1) {
              window.requestAnimationFrame(accelerate);
              return;
            }

            scheduleSlowMotion();
          };

          window.requestAnimationFrame(accelerate);
        }, pause);
      };

      setProgress(randomBetween(1, 3));
      scheduleSlowMotion();

      window.setTimeout(() => {
        slowPhaseActive = false;
        startFastProgress();
      }, slowPhaseDuration);
    });
  });
}

function terminalUpdateProjectPickerLabel() {
  const trigger = document.querySelector("[data-project-picker-trigger]");
  const menu = document.querySelector("[data-project-picker-menu]");
  if (!trigger || !menu) return;

  const selectLabel = getTranslatedValue("Select project");
  const selectedChoice = menu.querySelector('[data-project-choice][aria-checked="true"]');
  const selectedProject = selectedChoice?.querySelector(":scope > span:not(.menu-icon)")?.textContent.trim();
  trigger.setAttribute("aria-label", selectedProject ? `${selectLabel}: ${selectedProject}` : selectLabel);
  menu.setAttribute("aria-label", getTranslatedValue("Project selection"));
}

function terminalSetProjectPickerOpen(isOpen, restoreFocus = false) {
  const trigger = document.querySelector("[data-project-picker-trigger]");
  const menu = document.querySelector("[data-project-picker-menu]");
  if (!trigger || !menu) return;

  trigger.setAttribute("aria-expanded", String(isOpen));
  menu.hidden = !isOpen;

  if (isOpen) {
    const selected = menu.querySelector('[aria-checked="true"]');
    window.requestAnimationFrame(() => selected?.focus({ preventScroll: true }));
  } else if (restoreFocus) {
    trigger.focus();
  }
}

function terminalSetupProjectPicker() {
  const picker = document.querySelector("[data-project-picker]");
  const trigger = document.querySelector("[data-project-picker-trigger]");
  const menu = document.querySelector("[data-project-picker-menu]");
  const choices = Array.from(document.querySelectorAll("[data-project-choice]"));
  if (!picker || !trigger || !menu || !choices.length) return;

  terminalUpdateProjectPickerLabel();
  terminalSetProjectPickerOpen(false);

  trigger.addEventListener("click", (event) => {
    event.stopPropagation();
    terminalSetProjectPickerOpen(trigger.getAttribute("aria-expanded") !== "true");
  });

  trigger.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    terminalSetProjectPickerOpen(true);
  });

  menu.addEventListener("click", (event) => event.stopPropagation());
  menu.addEventListener("keydown", (event) => {
    const currentIndex = choices.indexOf(document.activeElement);
    let nextIndex = currentIndex;

    if (event.key === "ArrowDown") {
      nextIndex = (Math.max(currentIndex, -1) + 1) % choices.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = currentIndex <= 0 ? choices.length - 1 : currentIndex - 1;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = choices.length - 1;
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      terminalSetProjectPickerOpen(false, true);
      return;
    } else {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    choices[nextIndex].focus();
  });

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Node ? event.target : null;
    if (target && picker.contains(target)) return;
    terminalSetProjectPickerOpen(false);
  });

}

function terminalSetupCommands() {
  document.querySelectorAll("[data-command-button]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      terminalOpenMenu(button.dataset.commandButton, button);
    });
  });

  document.querySelectorAll("[data-command-menu]").forEach((menu) => {
    menu.addEventListener("keydown", terminalHandleMenuKeyboard);
    menu.addEventListener("click", (event) => event.stopPropagation());
  });

  document.querySelectorAll("[data-appearance-choice]").forEach((item) => {
    item.addEventListener("click", () => {
      terminalApplyAppearance(item.dataset.appearanceChoice);
      terminalCloseMenu(true);
    });
  });

  document.querySelectorAll("[data-tint-choice]").forEach((item) => {
    item.addEventListener("click", () => {
      terminalApplyTint(item.dataset.tintChoice);
      terminalCloseMenu(true);
    });
  });

  document.querySelectorAll("[data-action-link], [data-navigation-target]").forEach((item) => {
    item.addEventListener("click", () => terminalCloseMenu(false));
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest("[data-command-bar]")) terminalCloseMenu(false);
  });

  const commandBar = document.querySelector("[data-command-bar]");
  if (commandBar && "ResizeObserver" in window) {
    new ResizeObserver(terminalMeasureCommandBar).observe(commandBar);
  }

  window.addEventListener("resize", terminalMeasureCommandBar);
  terminalMeasureCommandBar();
}

function terminalSetupAccordions() {
  document.querySelectorAll("[data-accordion-toggle]").forEach((toggle) => {
    const expanded = toggle.getAttribute("aria-expanded") === "true";
    terminalSetAccordion(toggle, expanded);
    toggle.addEventListener("click", () => {
      terminalSetAccordion(toggle, toggle.getAttribute("aria-expanded") !== "true");
    });
  });
}

function terminalSetupKeyboard() {
  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    const navigationShortcut = terminalGetNavigationShortcutNumber(event);

    if (event.ctrlKey && !event.metaKey && terminalCommandHotkeys[key]) {
      event.preventDefault();
      terminalOpenMenu(terminalCommandHotkeys[key]);
      return;
    }

    if (event.altKey && navigationShortcut) {
      event.preventDefault();
      const target = terminalSectionIds[navigationShortcut - 1];
      const link = document.querySelector('[data-navigation-target="' + target + '"]');
      if (link) link.click();
      return;
    }

    if (event.key === "Escape") {
      if (terminalActiveMenu) {
        event.preventDefault();
        terminalCloseMenu(true);
      }
      return;
    }

    if (terminalActiveMenu || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.matches("input, textarea, select, [contenteditable='true']")) return;

    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      terminalMoveGlobalFocus(1);
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      terminalMoveGlobalFocus(-1);
    }
  });
}

function terminalSetupThemePreference() {
  const appearance = document.documentElement.dataset.appearance
    || terminalReadStorage(terminalStorageKeys.appearance, "system");
  const tint = document.documentElement.dataset.tint
    || terminalReadStorage(terminalStorageKeys.tint, "none");

  terminalApplyAppearance(appearance, false);
  terminalApplyTint(tint, false);

  const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
  colorScheme.addEventListener("change", () => {
    if (document.documentElement.dataset.appearance === "system") {
      terminalApplyAppearance("system", false);
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  terminalSetupThemePreference();
  terminalSetupCommands();
  terminalSetupAccordions();
  terminalSetupTimeline();
  terminalSetupSkillsDatabase();
  terminalSetupStack();
  terminalSetupCertificatePreviews();
  terminalSetupChat();
  terminalSetupProjectPicker();
  terminalSetupProjectRepositoryLoaders();
  terminalSetupKeyboard();
  terminalSkipIntroduction();

  document.documentElement.classList.add("terminal-ready");
});
