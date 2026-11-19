# Архитектурный блюпринт: Universal AI DAG Orchestrator (GameDev, FinOps & Native Mobile Edition)

## 1. Обзор проекта (Executive Summary)

**Суть проекта:** Распределенная доменно-независимая среда визуальной оркестрации (**Domain-Agnostic DAG Engine**) с плагинной архитектурой узлов. Система позволяет собирать на едином реактивном холсте надежные гибридные конвейеры (LLM/Vision + детерминированный код + компиляторы + ручная приемка) для трех различных бизнес-доменов:

* **Пакет №1: GameDev & Media Pack** — конвейерная генерация, валидация и постобработка игровых ассетов (2D-спрайты, UI-иконки, листы эмоций персонажей, 3D-текстуры) и нарративного контента в строгом соответствии с каноном игры (World Bible).
* **Пакет №2: FinOps, Procurement & Accounting Pack** — автоматизация разбора первичной документации (счета, УПД, выписки), математическая сверка расхождений, контроль закупочных цен и генерация регламентированной отчетности (Excel-сводки, XML/PDF налоговые декларации).
* **Пакет №3: Native Mobile Pack (iOS SwiftUI & Android Jetpack Compose)** — синхронная кодогенерация нативных мобильных экранов и фич из единой спецификации, автоматическая проверка компиляторами (`swiftc` / `kotlinc`), безголовый рендер снепшотов и визуальная сверка идентичности UI между iOS и Android.

**Какие фундаментальные инженерные проблемы решает ядро:**

1. **Неконсистентность генерации и рассинхрон платформ:** Обычные LLM выдают плавающий результат от запроса к запросу. Система решает это через централизованную инъекцию правил домена (World Bible для игр / Учетная политика и НК для финансов / Design Tokens и MVI-архитектура для мобилок) и жесткую валидацию схем (`Zod`).
2. **Недопустимость галлюцинаций в точных задачах (Neuro-Symbolic Architecture):** Нейросети используются строго для семантики, креатива, кодогенерации и OCR. Вся пиксельная геометрия, финансовая арифметика, упаковка нативных ресурсов (`Assets.xcassets` / `res/drawable`) и проверка типов выполняются изолированными детерминированными воркерами и компиляторами.
3. **Самокоррекция и двухконтурный контроль качества (Dual Self-Healing Loops):** Специализированные узлы-критики (`VisionCritic` для графики / `MathReconciler` для бухгалтерии / `Compiler + Cross-Platform Vision Parity Critic` для Swift и Kotlin) проверяют результат по чек-листам, формулам и стектрейсам компиляторов, автоматически возвращая брак на переработку.
4. **Хрупкость длинных цепочек (Durable Execution):** Тяжелые пайплайны не падают целиком при сетевом сбое одного API — каждый узел графа кэшируется по хэшу входов и перезапускается изолированно.

---

## 2. Высокоуровневая архитектура: «Универсальное Ядро + Доменные Плагины»

Архитектура жестко разделена на **Domain-Agnostic Core** (ядро, которое ничего не знает о предметной области и оперирует только графами, очередями и ссылками на артефакты) и подключаемые **Domain Node Packs**.

```mermaid
graph TD
    subgraph Client ["Уровень 1: Frontend (React + React Flow)"]
        UI[Универсальный холст графа]
        RegistryUI[Динамический рендерер UI-инспекторов из плагинов]
        Store[Zustand State + SSE/WS Live Stream]
    end

    subgraph CoreBFF ["Уровень 2: Domain-Agnostic Core (Node.js / TypeScript)"]
        Gateway[Fastify API + SSE/WS Server]
        PluginReg[Dynamic Node Plugin Registry]
        DAG[DAG Compiler, Hash Cache & Topological Runner]
        Queue[BullMQ + Redis: Durable Execution & Retries]
        Router[AI Gateway: Роутинг моделей и FinOps-телеметрия]
        Audit[(PostgreSQL / SQLite: Стейт, Кэш и Immutable Audit Log)]
    end

    subgraph Packs ["Подключаемые пакеты узлов (Domain Node Packs)"]
        GamePack["📦 GameDev Pack (Лор, Спрайты, Палитры)"]
        FinPack["📦 FinOps & Tax Pack (OCR счетов, Сверка, Декларации)"]
        MobilePack["📦 Native Mobile Pack (SwiftUI + Jetpack Compose)"]
    end

    subgraph ExternalAI ["Внешние и локальные AI-провайдеры"]
        LLM[Text & Code LLMs: JSON / Swift / Kotlin]
        Vision[Vision LLMs: Авто-критика спрайтов, OCR и UI Parity QA]
        ImgGen[Image Gen APIs: Диффузионные и спрайтовые модели]
    end

    subgraph Workers ["Уровень 3: Детерминированные воркеры и Сборщики"]
        MediaEngine["Python Media Engine: Pillow, OpenCV, Rembg, xcassets/drawable"]
        FinEngine["Python FinOps Engine: Pandas, Polars, OpenPyXL, XML/PDF"]
        NativeWorker["Native Build & Snapshot Runner: kotlinc + Paparazzi / swiftc + SnapshotTesting"]
    end

    UI <-->|"WS / SSE (Статусы, Токены, Ссылки на артефакты)"| Gateway
    Gateway --> DAG
    PluginReg <--> Packs
    DAG --> PluginReg
    DAG --> Queue
    Queue --> Router
    Router --> LLM
    Router --> Vision
    Router --> ImgGen
    Queue --> Workers
    Workers --> Audit
    Router --> Audit
```

---

## 3. Технологический стек

| Слой | Технологии | Обоснование выбора |
| :--- | :--- | :--- |
| **Frontend** | React, TypeScript, **@xyflow/react (React Flow)**, Zustand, TailwindCSS | React Flow дает виртуализацию канваса; динамический маппинг компонентов позволяет рендерить превью пиксель-арта, таблицы сверки счетов и Side-by-Side сравнение экранов iOS/Android. |
| **Orchestration Core (BFF)** | **Node.js (TypeScript)**, Fastify / Hono, **BullMQ (Redis)**, **Zod**, Vercel AI SDK | Неблокирующий I/O идеален для параллельного ожидания десятков API-запросов. Zod гарантирует 100% соблюдение контрактов на границах между любыми плагинами. |
| **Deterministic Python Worker** | **Python 3.12**, FastAPI, **Pillow / OpenCV** (медиа и упаковка ассетов), **Pandas / Polars / OpenPyXL / ReportLab** (финансы) | Единый Python-микросервис закрывает матричные операции над изображениями, нарезку под плотности экранов (`@1x..@3x`, `mdpi..xxxhdpi`) и точную финансовую математику. |
| **Native Build & Snapshot Worker** | **Kotlin (`kotlinc` + Gradle + CashApp Paparazzi / Roborazzi)**, **Swift (`swiftc` / `xcodebuild` + `swift-snapshot-testing`)** | Позволяет компилировать сгенерированный код и рендерить PNG-скриншоты `@Preview` компонентов в безголовом режиме (Headless JVM для Android прямо на Linux; локальный агент или macOS CI-раннер для iOS). |
| **Storage & Audit** | **PostgreSQL (+ pgvector)** или **SQLite (+ sqlite-vec)**, локальная ФС / S3 (MinIO) | Тяжелые бинарные файлы (PNG, PDF, XLSX, снэпшоты экранов) хранятся на диске/S3, а между узлами передаются только легковесные дескрипторы `ArtifactRef`. |
| **Observability** | **Langfuse** + внутренний **Immutable Audit Trail** | Трейсинг стоимости каждого запуска + неизменяемый журнал аудита. |

---

## 4. Универсальные архитектурные паттерны (Сопоставление трех доменов)

Ядро использует 5 фундаментальных паттернов. При смене домена меняется только начинка плагинов:

| Архитектурный паттерн | В GameDev (`packages/nodes-gamedev`) | В Бухгалтерии и Закупках (`packages/nodes-finops`) | В Нативной Мобильной Разработке (`packages/nodes-mobile`) |
| :--- | :--- | :--- | :--- |
| **1. Инжектор правил (RAG / Context Node)** | **`LoreInjectorNode`:** Канон вселенной, LUT-палитра, тон диалогов. | **`TaxAndPolicyInjectorNode`:** Ставки налогов, лимиты бюджетов, правила НК. | **`DesignSystemAndArchNode`:** Дизайн-токены (цвета, отступы, шрифты), правила MVI / Clean Architecture, версии SDK. |
| **2. Мультимодальный вход и синтез** | **`PromptCompilerNode`:** Превращает идею в игровой JSON и ТЗ-промпт для генератора графики. | **`DocumentVisionExtractorNode`:** Извлекает из сканов PDF/УПД строгий JSON (`InvoiceSchema`). | **`ScreenSpecPlannerNode`:** Из PRD или скетча формирует платформо-независимый контракт экрана (`ScreenState`, `Action`, `Navigation`, `OpenAPI`). |
| **3. Контроль качества (Critic / Self-Healing Loop)** | **`VisionCriticNode`:** Проверяет спрайт по чек-листу (сетка $32\times32$ / $64\times64$, обрезка, фон). | **`MathAndAnomalyReconcilerNode`:** Сверяет `Кол-во * Цена == Сумма`, НДС и ловит завышение цен в закупках. | **`CompilerGate` + `CrossPlatformVisionCritic`:** Сначала ловит ошибки компиляции `swiftc`/`kotlinc`, затем сравнивает PNG-рендеры iOS и Android бок о бок. |
| **4. Детерминированный процессор** | **`PixelProcessorNode`:** Удаление фона (`rembg`), квантизация палитры, сборка Sprite Sheet. | **`ReportAndTaxBuilderNode`:** Расчет налоговой базы в Pandas, сборка `.xlsx` и `.xml`/`.pdf` деклараций. | **`NativeAssetPackager` & `SnapshotRunner`:** Генерация `Assets.xcassets` и `res/drawable-*`, генерация кода темы и безголовый рендер `@Preview`. |
| **5. Ручной шлюз (Human-in-the-Loop)** | **`HumanGateNode` (Art Director View):** Сравнение спрайтов в зуме $1\times / 4\times$ и экспорт в движок. | **`HumanGateNode` (Accountant View):** Таблица сверки с подсветкой расхождений и кнопкой `Approve`. | **`HumanGateNode` (Mobile Lead View):** Side-by-Side инспектор скриншотов SwiftUI vs Compose + дифф кода перед созданием Git PR. |

---

## 5. Спецификация узлов по пакетам (Node Catalog)

### 5.1. Пакет `nodes-gamedev` (Игровые ассеты и нарратив)

1. **`LoreInjectorNode`** — выдает константы стиля игры, эпоху, палитру и референсы.
2. **`PromptCompilerNode`** — генерирует `GameData JSON` (биография, характеристики, реплики) + технический `VisualPrompt`.
3. **`ImageGeneratorNode`** — абстракция над графическими API с режимами `Draft` и `Production`.
4. **`VisionCriticNode`** — мультимодальный ОТК. Возвращает `passed: boolean`, список дефектов и `suggestedPromptFix` для автоматического перезапуска.
5. **`PixelProcessorNode`** — Python-обработчик: хромакей/удаление фона, привязка к фиксированной палитре, центрирование и упаковка в атлас.

### 5.2. Пакет `nodes-finops` (Закупки, Бухгалтерия и Налоги)

1. **`SourceIngestNode`** — забирает файлы из папки или почты (PDF-счета, сканы актов, выписки 1С/CSV) и регистрирует их как `ArtifactRef`.
2. **`DocumentVisionExtractorNode`** — прогоняет сканы и PDF через Vision-модель со строгой `Zod`-схемой (`InvoiceSchema`).
3. **`MathAndAnomalyReconcilerNode`** — Python-контур проверяет сходимость построчных сумм с итогом документа и платежным поручением до копейки, а аналитический контур ищет отклонения цен от истории закупок.
4. **`TaxAndReportBuilderNode`** — формирует сводный отчет по закупкам в `.xlsx` с формулами и заполняет XML/PDF-шаблон налоговой декларации.

### 5.3. Пакет `nodes-mobile` (Нативная разработка iOS SwiftUI + Android Jetpack Compose)

Архитектура пакета строится по принципу **«Двуглавого Конвейера» (Single Spec $\rightarrow$ Dual Native Targets)**: проектирование и ассеты едины, а кодогенерация и компиляция идут двумя параллельными синхронизированными ветками.

```mermaid
graph TD
    Spec["1. ScreenSpecPlannerNode (Единый State, Events, API & Design Tokens)"]
    Assets["2. NativeAssetPackagerNode (Мастер-иконка -> Assets.xcassets & res/drawable)"]
    
    Spec --> SwiftGen["3a. SwiftUICodegenNode (Swift 6, @Observable, SwiftUI View)"]
    Spec --> KotlinGen["3b. ComposeCodegenNode (Kotlin, ViewModel, StateFlow, @Composable)"]
    Assets --> SwiftGen
    Assets --> KotlinGen

    SwiftGen --> SwiftBuild["4a. SwiftCompilerAndSnapshotNode (swiftc / xcodebuild + SnapshotTesting)"]
    KotlinGen --> KotlinBuild["4b. KotlinCompilerAndPaparazziNode (kotlinc + CashApp Paparazzi JVM Render)"]

    SwiftBuild -- "Ошибка компиляции (Stacktrace)" --> SwiftGen
    KotlinBuild -- "Ошибка компиляции (Stacktrace)" --> KotlinGen

    SwiftBuild -- "ios_preview.png" --> ParityCritic["5. CrossPlatformVisionCriticNode (Side-by-Side UI & HIG/Material QA)"]
    KotlinBuild -- "android_preview.png" --> ParityCritic

    ParityCritic -- "Верстка разъехалась (Visual Bug Report)" --> SwiftGen
    ParityCritic -- "Верстка разъехалась (Visual Bug Report)" --> KotlinGen
    ParityCritic -- "Passed == true" --> GitExport["6. NativeGitExporterNode (PR в iOS и Android репозитории)"]
```

1. **`DesignSystemAndArchNode`** — хранит единый JSON дизайн-токенов (цвета Dark/Light, типографика, радиусы скругления, сетка отступов $4/8\text{ pt}$) и архитектурный стандарт (например, строгий MVI или KMP — Kotlin Multiplatform для шаринга бизнес-логики).
2. **`ScreenSpecPlannerNode`** — преобразует пользовательскую историю или скетч экрана в платформо-независимую спецификацию: структуру `UiState`, список `UiEvent`, контракты сетевого слоя и перечень необходимых графических иконок/иллюстраций.
3. **`NativeAssetPackagerNode`** — детерминированный Python-узел, который берет сгенерированные в графе иконки/иллюстрации и автоматически собирает два нативных бандла:
   * Для **iOS**: формирует каталог `Assets.xcassets` с нарезкой `@1x`, `@2x`, `@3x`, генерирует валидный `Contents.json` и цветовые наборы `.colorset`.
   * Для **Android**: раскладывает графику по папкам `drawable-mdpi .. xxxhdpi` (или конвертирует в `VectorDrawable` XML) и генерирует файлы `Color.kt` / `Theme.kt` для Material 3.
4. **`SwiftUICodegenNode` & `ComposeCodegenNode`** — параллельные узлы кодогенерации:
   * Ветка iOS генерирует строго типизированный код на **Swift / SwiftUI** (включая `#Preview` макросы и поддержку Dynamic Type / SafeArea).
   * Ветка Android генерирует код на **Kotlin / Jetpack Compose** (включая `@Preview` аннотации и модификаторы Material 3).
5. **`CompilerAndSnapshotNode` (Контур №1: Синтаксический и рендер-контроль):**
   * Запускает проверку компиляции (`kotlinc` / `swiftc`). Если LLM допустила ошибку типизации, забыла импорт или нарушила правила `Swift Concurrency (Sendable)`, узел перехватывает `stderr` компилятора и автоматически возвращает его в узел кодогенерации без участия человека.
   * При успешной компиляции рендерит PNG-скриншот экрана в безголовом режиме: для Android — через **CashApp Paparazzi / Roborazzi** прямо на JVM (без запуска тяжелого Android-эмулятора, работает в обычном Linux-контейнере за 2–3 секунды); для iOS — через локальный/облачный macOS-воркер (`swift-snapshot-testing`).
6. **`CrossPlatformVisionCriticNode` (Контур №2: Мультимодальный контроль идентичности):**
   * Принимает на вход два сгенерированных скриншота (`ios_screen.png` и `android_screen.png`) и исходную спецификацию экрана.
   * Проверяет отсутствие визуальных багов (обрезанный текст, наложение элементов, потерянные отступы SafeArea, нечитаемый контраст) и **визуальную консистентность между платформами**.
   * Если на одной из платформ поехала верстка, возвращает точечный промпт-исправление именно в отставшую ветку (`iOS` или `Android`).

---

## 6. Ядро системы: Контракты данных и Plugin Registry (TypeScript)

Чтобы ядро оставалось полностью независимым от бизнес-логики, вводятся три базовых интерфейса: **`ArtifactRef`** (передача тяжелых файлов по ссылке), **`ExecutionContext`** (доступ к ИИ, Python-воркеру и нативным сборщикам) и **`NodePluginDefinition`** (единый контракт любого плагина).

```typescript
import { z } from 'zod';

// 1. Универсальная ссылка на файл (спрайт, PDF-счет, снэпшот экрана или исходный код .swift/.kt)
// Передается между узлами вместо сырых мегабайтов в JSON
export const ArtifactRefSchema = z.object({
  artifactId: z.string().uuid(),
  mimeType: z.enum([
    'image/png',
    'image/webp',
    'application/pdf',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/xml',
    'application/json',
    'text/x-swift',
    'text/x-kotlin',
    'application/zip', // Для упакованных Assets.xcassets и res/drawable
  ]),
  storageUri: z.string(), // Путь на локальном диске или s3://bucket/path
  checksumSha256: z.string(), // Гарантия неизменности файла для кэша и аудита
  meta: z.record(z.unknown()).optional(), // Доп. метаданные (разрешение, платформа iOS/Android или номер счета)
});

export type ArtifactRef = z.infer<typeof ArtifactRefSchema>;

// 2. Статусы выполнения узла на канвасе
export type NodeExecutionStatus =
  | 'IDLE'
  | 'CACHED'
  | 'QUEUED'
  | 'RUNNING'
  | 'COMPILING'  // Прогон через swiftc / kotlinc
  | 'VALIDATING' // Работа VisionCritic или MathReconciler
  | 'RETRYING'
  | 'WAITING_APPROVAL' // Остановка на HumanGateNode
  | 'COMPLETED'
  | 'FAILED';

// 3. Контекст исполнения, который Core Engine передает внутрь плагина
export interface ExecutionContext {
  runId: string;
  nodeId: string;
  attempt: number;
  aiRouter: {
    generateStructured: <T>(params: {
      modelTier: 'fast' | 'reasoning' | 'vision' | 'codegen';
      prompt: string;
      schema: z.ZodType<T>;
      attachments?: ArtifactRef[];
    }) => Promise<T>;
  };
  pythonWorker: {
    invoke: <TReq, TRes>(endpoint: string, payload: TReq) => Promise<TRes>;
  };
  nativeBuildRunner: {
    compileAndSnapshot: (params: {
      platform: 'ios-swiftui' | 'android-compose';
      sourceFiles: ArtifactRef[];
      assetBundle?: ArtifactRef;
      deviceProfile: 'compact' | 'regular' | 'tablet';
    }) => Promise<{
      success: boolean;
      compilerDiagnostics: string[];
      snapshotImage?: ArtifactRef;
    }>;
  };
  artifacts: {
    save: (buffer: Buffer, mimeType: ArtifactRef['mimeType'], meta?: Record<string, unknown>) => Promise<ArtifactRef>;
    read: (ref: ArtifactRef) => Promise<Buffer>;
  };
  audit: {
    logDecision: (action: string, details: Record<string, unknown>) => Promise<void>;
  };
}

// 4. Контракт плагина узла (Dynamic Node Plugin Definition)
// Любой новый пакет (GameDev, FinOps, Mobile) просто экспортирует массив таких объектов
export interface NodePluginDefinition<
  TConfigSchema extends z.ZodTypeAny = z.ZodTypeAny,
  TInputSchema extends z.ZodTypeAny = z.ZodTypeAny,
  TOutputSchema extends z.ZodTypeAny = z.ZodTypeAny
> {
  type: string; // Например: 'gamedev.pixel_processor', 'finops.invoice_extractor', 'mobile.compose_codegen'
  domainPack: 'core' | 'gamedev' | 'finops' | 'mobile';
  title: string;
  description: string;
  configSchema: TConfigSchema; // Настройки внутри инспектора ноды
  inputSchema: TInputSchema;   // Валидация входящих ребер графа
  outputSchema: TOutputSchema; // Валидация выхода перед передачей дальше
  cacheable: boolean;          // Можно ли брать результат из кэша по SHA-256 входов
  execute: (
    input: z.infer<TInputSchema>,
    config: z.infer<TConfigSchema>,
    ctx: ExecutionContext
  ) => Promise<z.infer<TOutputSchema>>;
}

// 5. Реестр плагинов ядра (Core Registry)
export class NodeRegistry {
  private plugins = new Map<string, NodePluginDefinition>();

  registerPack(pack: NodePluginDefinition[]) {
    for (const plugin of pack) {
      if (this.plugins.has(plugin.type)) {
        throw new Error(`Duplicate node type registered: ${plugin.type}`);
      }
      this.plugins.set(plugin.type, plugin);
    }
  }

  get(type: string): NodePluginDefinition {
    const plugin = this.plugins.get(type);
    if (!plugin) throw new Error(`Unknown node plugin: ${type}`);
    return plugin;
  }
}
```

---

## 7. Ключевые архитектурные достоинства (Для резюме и собеседований)

1. **Open-Closed Principle (Расширяемость через плагины):**
   Ядро оркестратора закрыто для модификации, но открыто для расширения. Добавление вертикалей «Бухгалтерия» или «Нативная разработка под iOS/Android» требует 0 изменений в коде планировщика очередей, WebSockets или кэширования — достаточно зарегистрировать новый пакет в `NodeRegistry`.
2. **Двухконтурная верификация нативного кода (Compiler + Vision Loop):**
   Генерация мобильных приложений на Swift и Kotlin защищена от галлюцинаций дважды: сначала код проходит жесткий фильтр компилятора (`swiftc` / `kotlinc`), а затем безголовый рендер экрана проверяется мультимодальной моделью на визуальную идентичность между iOS и Android.
3. **Экономия ресурсов за счет Headless-рендеринга:**
   Использование JVM-рендерера **Paparazzi / Roborazzi** для Jetpack Compose и удаленных раннеров для SwiftUI позволяет проверять верстку на разных размерах экранов за секунды прямо на легком Linux VPS без поднятия тяжелых эмуляторов Android и симуляторов iOS.
4. **Content-Addressable Caching & Artifact References:**
   Вместо пересылки мегабайтных PNG, PDF и архивов ресурсов через Redis система передает легковесные структуры `ArtifactRef` с криптографическим хэшем `checksumSha256`. Если входы узла не изменились, повторный запуск графа берется из кэша за миллисекунды и стоит $\$0.00$.
5. **Enterprise-Grade Audit Trail (Прослеживаемость решений):**
   Каждая трансформация данных и каждое действие человека в `HumanGateNode` записывается в неизменяемый журнал аудита с привязкой к `runId` и `checksumSha256` исходного артефакта.

---

## 8. Дорожная карта разработки (От ядра к трем доменным пакетам)

### Фаза 1: Domain-Agnostic Core + Базовый UI (Weekend 1)

* [ ] Инициализация монорепозитория (`packages/core-types`, `apps/web`, `apps/bff`, `apps/python-worker`).
* [ ] Реализация `NodeRegistry`, топологического раннера DAG на Node.js, кэширования по `SHA-256` в SQLite/Postgres и стриминга статусов через **SSE**.
* [ ] Базовый холст **React Flow** с универсальными узлами `Core.Input`, `Core.BatchIterator` и `Core.HumanGate`.

### Фаза 2: Пакет №1 — `GameDev & Media Pack` (Weekend 2–3)

* [ ] Реализация узлов `LoreInjector`, `PromptCompiler`, `ImageGenerator` и `VisionCritic` (с автоматическим циклом возврата при браке композиции).
* [ ] Подключение эндпоинтов `/media/*` в Python-воркере (`rembg`, `Pillow` palette quantization, нарезка спрайт-листов $32\times32$ и $64\times64$).
* [ ] Кастомный виджет превью для геймдева (пиксельный зум, просмотр анимации по кадрам, экспорт напрямую в папку игры).

### Фаза 3: Пакет №2 — `FinOps, Procurement & Tax Pack` (Weekend 4)

* [ ] Реализация `DocumentVisionExtractor` для парсинга PDF-счетов, чеков и накладных в строгую схему `InvoiceSchema`.
* [ ] Подключение эндпоинтов `/finops/*` в Python-воркере (`Pandas`/`Polars` для построчной арифметической сверки сумм и НДС, детекция ценовых аномалий по истории закупок).
* [ ] Генератор выходных форм (`OpenPyXL` для сводных таблиц закупок с формулами и шаблонизатор XML/PDF для налоговых деклараций) + табличный UI-инспектор для ручного аппрува расхождений.

### Фаза 4: Пакет №3 — `Native Mobile Pack (SwiftUI & Jetpack Compose)` (Weekend 5–6)

* [ ] Реализация `ScreenSpecPlannerNode` и упаковщика ассетов `NativeAssetPackagerNode` (авто-генерация `Assets.xcassets` и `res/drawable-*` из мастер-спрайтов).
* [ ] Реализация параллельных кодогенераторов `SwiftUICodegenNode` и `ComposeCodegenNode` с циклом обратной связи от компиляторов `swiftc` и `kotlinc`.
* [ ] Подключение безголового рендера превью (`Paparazzi` для Android и `SnapshotTesting` для iOS) и узла `CrossPlatformVisionCriticNode` для автоматического выравнивания верстки между двумя платформами.