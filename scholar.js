/* Scholar: Antivergil's academic hub. Curated research tools, evidence-based study methods,
   step-by-step tutorials, a live journal lookup (OpenAlex), the student archive and the
   community guidelines, laid out like a journal's website.
   Each section has its own address under /scholar/. This file loads before app.js so it can
   read the address the visitor arrived at before the app rewrites it. */
(function () {
  const SECTIONS = [
    { id: "stacks", slug: "stacks", label: "Research stacks" },
    { id: "resources", slug: "resources", label: "Resources" },
    { id: "library", slug: "library", label: "Saved" },
    { id: "journals", slug: "journals", label: "Journal finder" },
    { id: "archive", slug: "archive", label: "Student archive" },
  ];

  const RESOURCES = [
    { id: "find", title: "Search the literature", color: "#3e63dd", lede: "Where to start, and where the full text lives.", items: [
      { name: "Google Scholar", url: "https://scholar.google.com", note: "Broadest search; use “Cited by” to move forward in time." },
      { name: "Semantic Scholar", url: "https://www.semanticscholar.org", note: "Citation graph, influential citations, TLDR summaries." },
      { name: "Columbia Libraries", url: "https://library.columbia.edu", note: "Databases, e-journals and interlibrary loan.", tag: "Columbia" },
      { name: "CLIO", url: "https://clio.columbia.edu", note: "Columbia's catalog of books, articles and archives.", tag: "Columbia" },
      { name: "Web of Science", url: "https://www.webofscience.com", note: "Curated citation index across disciplines.", tag: "Columbia" },
      { name: "Scopus", url: "https://www.scopus.com", note: "Abstracts, citations and author profiles.", tag: "Columbia" },
      { name: "JSTOR", url: "https://www.jstor.org", note: "Humanities and social-science journal archive." },
      { name: "PubMed", url: "https://pubmed.ncbi.nlm.nih.gov", note: "Biomedical and life-science literature." },
      { name: "dblp", url: "https://dblp.org", note: "Computer-science bibliography by author and venue." },
      { name: "OpenAlex", url: "https://openalex.org", note: "Open index of works, authors and journals." },
      { name: "WorldCat", url: "https://search.worldcat.org", note: "Find a book in libraries worldwide." },
      { name: "BASE", url: "https://www.base-search.net", note: "Open-access search across 400M+ documents." },
      { name: "CORE", url: "https://core.ac.uk", note: "Full texts from open repositories worldwide." },
      { name: "Dimensions", url: "https://app.dimensions.ai", note: "Links papers, grants, patents and trials." },
      { name: "Google Books", url: "https://books.google.com", note: "Search inside millions of books." },
      { name: "Internet Archive Scholar", url: "https://scholar.archive.org", note: "Preserved copies of open papers." },
      { name: "ProQuest Dissertations", url: "https://www.proquest.com", note: "Theses and dissertations.", tag: "Columbia" },
    ] },
    { id: "ai", title: "AI research assistants", color: "#ee6f2d", lede: "Faster discovery. Always check the source.", items: [
      { name: "Elicit", url: "https://elicit.com", note: "Find papers and extract findings into a table." },
      { name: "Consensus", url: "https://consensus.app", note: "Answers questions from peer-reviewed papers." },
      { name: "scite", url: "https://scite.ai", note: "Shows whether citations support or dispute a claim." },
      { name: "alphaXiv", url: "https://www.alphaxiv.org", note: "Discuss and ask questions on arXiv papers." },
      { name: "NotebookLM", url: "https://notebooklm.google.com", note: "Chat with your own PDFs and notes." },
      { name: "Perplexity", url: "https://www.perplexity.ai", note: "Web answers with cited sources." },
      { name: "SciSpace", url: "https://scispace.com", note: "Explain a PDF and search papers." },
      { name: "Undermind", url: "https://www.undermind.ai", note: "Deep, slow search for hard-to-find papers." },
    ] },
    { id: "map", title: "Map a field", color: "#0090c0", lede: "See how papers connect before you read them.", items: [
      { name: "Connected Papers", url: "https://www.connectedpapers.com", note: "A graph of papers similar to one you choose." },
      { name: "ResearchRabbit", url: "https://www.researchrabbit.ai", note: "Collections that suggest related work and authors." },
      { name: "Litmaps", url: "https://www.litmaps.com", note: "Citation maps that update as new papers appear." },
      { name: "Hugging Face Papers", url: "https://huggingface.co/papers", note: "Daily trending AI papers, with code and models." },
      { name: "Inciteful", url: "https://inciteful.xyz", note: "Free citation-network explorer." },
      { name: "Papers with Code (archive)", url: "https://paperswithcode.com", note: "Benchmarks and code for ML papers." },
    ] },
    { id: "preprints", title: "Preprint servers", color: "#d6409f", lede: "The newest work, before peer review.", items: [
      { name: "arXiv", url: "https://arxiv.org", note: "Physics, maths, CS, statistics, economics, EE." },
      { name: "bioRxiv", url: "https://www.biorxiv.org", note: "Biology preprints." },
      { name: "medRxiv", url: "https://www.medrxiv.org", note: "Health-science preprints." },
      { name: "SSRN", url: "https://www.ssrn.com", note: "Economics, law, finance and social sciences." },
      { name: "ChemRxiv", url: "https://chemrxiv.org", note: "Chemistry preprints." },
      { name: "EarthArXiv", url: "https://eartharxiv.org", note: "Earth and planetary science." },
      { name: "OSF Preprints", url: "https://osf.io/preprints", note: "PsyArXiv, SocArXiv and other community servers." },
      { name: "PsyArXiv", url: "https://osf.io/preprints/psyarxiv", note: "Psychology preprints." },
      { name: "SocArXiv", url: "https://osf.io/preprints/socarxiv", note: "Social-science preprints." },
      { name: "Research Square", url: "https://www.researchsquare.com", note: "Multidisciplinary preprints, often under review." },
    ] },
    { id: "read", title: "Get & read papers", color: "#30a46c", lede: "Legal free copies and better reading.", items: [
      { name: "Unpaywall", url: "https://unpaywall.org", note: "Browser extension that finds free legal PDFs." },
      { name: "Semantic Reader", url: "https://www.semanticscholar.org/product/semantic-reader", note: "PDF reader with inline citation cards." },
      { name: "Hypothesis", url: "https://web.hypothes.is", note: "Annotate any web page or PDF, alone or with a group." },
      { name: "Columbia ILL", url: "https://library.columbia.edu/services/interlibrary-services.html", note: "Request what Columbia doesn't hold.", tag: "Columbia" },
      { name: "Zotero Connector", url: "https://www.zotero.org/download/connectors", note: "Save papers and PDFs from the browser in one click." },
      { name: "Open Access Button", url: "https://openaccessbutton.org", note: "Find a free copy or request one from the author." },
      { name: "Columbia LibKey Nomad", url: "https://thirdiron.com/downloadnomad/", note: "One-click PDF access through Columbia.", tag: "Columbia" },
    ] },
    { id: "cite", title: "Manage & cite", color: "#12a594", lede: "Keep every source, cite in any style.", items: [
      { name: "Zotero", url: "https://www.zotero.org", note: "Free reference manager with Word and Docs plugins." },
      { name: "Better BibTeX", url: "https://retorque.re/zotero-better-bibtex/", note: "Stable citation keys for Zotero and LaTeX." },
      { name: "ZoteroBib", url: "https://zbib.org", note: "Quick bibliography, no account needed." },
      { name: "Mendeley", url: "https://www.mendeley.com", note: "Reference manager with PDF annotation." },
      { name: "ORCID", url: "https://orcid.org", note: "Your permanent researcher ID." },
      { name: "EndNote", url: "https://endnote.com", note: "Reference manager many labs use.", tag: "Columbia" },
      { name: "Citation Style Language", url: "https://citationstyles.org", note: "Styles behind Zotero and Mendeley." },
      { name: "doi2bib", url: "https://www.doi2bib.org", note: "Turn a DOI into a BibTeX entry." },
    ] },
    { id: "write", title: "Write & typeset", color: "#8e4ec6", lede: "From first draft to camera-ready.", items: [
      { name: "Overleaf", url: "https://www.overleaf.com", note: "LaTeX in the browser, with templates and collaboration." },
      { name: "Typst", url: "https://typst.app", note: "A modern, faster alternative to LaTeX." },
      { name: "Detexify", url: "https://detexify.kirelabs.org", note: "Draw a symbol, get its LaTeX command." },
      { name: "Tables Generator", url: "https://www.tablesgenerator.com", note: "Build LaTeX and Markdown tables visually." },
      { name: "Purdue OWL", url: "https://owl.purdue.edu", note: "Style guides for APA, MLA and Chicago." },
      { name: "Academic Phrasebank", url: "https://www.phrasebank.manchester.ac.uk", note: "Phrases for each part of a paper." },
      { name: "LanguageTool", url: "https://languagetool.org", note: "Grammar and style checker; free tier." },
      { name: "Grammarly", url: "https://www.grammarly.com", note: "Grammar and clarity suggestions." },
      { name: "DeepL", url: "https://www.deepl.com", note: "High-quality translation for reading and drafts." },
      { name: "Hemingway Editor", url: "https://hemingwayapp.com", note: "Highlights long and hard-to-read sentences." },
      { name: "Columbia Writing Center", url: "https://www.college.columbia.edu/core/uwp/writing-center", note: "Free one-on-one writing consultations.", tag: "Columbia" },
    ] },
    { id: "data", title: "Data & code", color: "#e5484d", lede: "Find data, run analysis, share it.", items: [
      { name: "Google Colab", url: "https://colab.research.google.com", note: "Free notebooks with GPUs." },
      { name: "Kaggle", url: "https://www.kaggle.com", note: "Datasets, notebooks and competitions." },
      { name: "Hugging Face", url: "https://huggingface.co", note: "Models and datasets for machine learning." },
      { name: "Our World in Data", url: "https://ourworldindata.org", note: "Clean global data on health, economy and climate." },
      { name: "FRED", url: "https://fred.stlouisfed.org", note: "US and international economic time series." },
      { name: "IPUMS", url: "https://www.ipums.org", note: "Harmonised census and survey microdata." },
      { name: "Data.gov", url: "https://data.gov", note: "US government open data." },
      { name: "GitHub", url: "https://github.com", note: "Host code; free Pro through the Student Pack." },
      { name: "Zenodo", url: "https://zenodo.org", note: "Archive data and code with a DOI." },
      { name: "OSF", url: "https://osf.io", note: "Preregister studies and share materials." },
      { name: "Google Dataset Search", url: "https://datasetsearch.research.google.com", note: "Search datasets across the web." },
      { name: "ICPSR", url: "https://www.icpsr.umich.edu", note: "Social-science survey data archive.", tag: "Columbia" },
      { name: "World Bank Open Data", url: "https://data.worldbank.org", note: "Development indicators by country." },
      { name: "UCI ML Repository", url: "https://archive.ics.uci.edu", note: "Classic machine-learning datasets." },
      { name: "Harvard Dataverse", url: "https://dataverse.harvard.edu", note: "Datasets shared with published papers." },
      { name: "US Census Data", url: "https://data.census.gov", note: "US population and economic data." },
    ] },
    { id: "figures", title: "Figures & stats", color: "#f76b15", lede: "Clear charts and diagrams.", items: [
      { name: "draw.io", url: "https://app.diagrams.net", note: "Free diagrams and flowcharts." },
      { name: "BioRender", url: "https://www.biorender.com", note: "Scientific illustrations for biology." },
      { name: "Datawrapper", url: "https://www.datawrapper.de", note: "Publication-ready charts and maps." },
      { name: "JASP", url: "https://jasp-stats.org", note: "Point-and-click statistics, free." },
      { name: "R", url: "https://www.r-project.org", note: "Statistics and graphics; use with RStudio." },
      { name: "Jupyter", url: "https://jupyter.org", note: "Notebooks for Python, R and Julia." },
      { name: "ColorBrewer", url: "https://colorbrewer2.org", note: "Colour-blind-safe palettes for maps and charts." },
      { name: "Matplotlib gallery", url: "https://matplotlib.org/stable/gallery/", note: "Copy-ready plotting examples." },
      { name: "Inkscape", url: "https://inkscape.org", note: "Free vector editor for polishing figures." },
      { name: "Desmos", url: "https://www.desmos.com/calculator", note: "Graph functions instantly." },
      { name: "Wolfram|Alpha", url: "https://www.wolframalpha.com", note: "Compute maths, units and data." },
    ] },
    { id: "publish", title: "Choose where to publish", color: "#5b5bd6", lede: "Pick a venue and avoid predatory journals.", items: [
      { name: "Jane", url: "https://jane.biosemantics.org", note: "Paste an abstract, get matching journals." },
      { name: "SCImago Journal Rank", url: "https://www.scimagojr.com", note: "Journal quartiles (Q1–Q4) by subject." },
      { name: "Master Journal List", url: "https://mjl.clarivate.com", note: "Check if a journal is indexed in Web of Science." },
      { name: "DOAJ", url: "https://doaj.org", note: "Vetted open-access journals." },
      { name: "Think. Check. Submit.", url: "https://thinkchecksubmit.org", note: "Checklist to spot predatory publishers." },
      { name: "Retraction Watch", url: "https://retractionwatch.com", note: "Track retractions before you cite." },
      { name: "Journal Citation Reports", url: "https://jcr.clarivate.com", note: "Official impact factors and JCR quartiles.", tag: "Columbia" },
      { name: "Sherpa Romeo", url: "https://openpolicyfinder.jisc.ac.uk", note: "Check a journal's preprint and open-access policy." },
      { name: "Edanz Journal Selector", url: "https://www.edanz.com/journal-selector", note: "Match a manuscript to journals." },
    ] },
    { id: "learn", title: "Learn methods", color: "#0d74ce", lede: "Free courses for the skills research needs.", items: [
      { name: "MIT OpenCourseWare", url: "https://ocw.mit.edu", note: "Full MIT course materials, free." },
      { name: "Khan Academy", url: "https://www.khanacademy.org", note: "Refresh maths and statistics from scratch." },
      { name: "3Blue1Brown", url: "https://www.3blue1brown.com", note: "Visual intuition for linear algebra and calculus." },
      { name: "StatQuest", url: "https://statquest.org", note: "Statistics and ML explained clearly." },
      { name: "fast.ai", url: "https://course.fast.ai", note: "Practical deep learning course." },
      { name: "Software Carpentry", url: "https://software-carpentry.org/lessons/", note: "Shell, Git and Python for researchers." },
      { name: "Missing Semester", url: "https://missing.csail.mit.edu", note: "The tools CS classes skip: shell, Git, editors." },
      { name: "LinkedIn Learning", url: "https://www.linkedin.com/learning", note: "Video courses on software and skills.", tag: "Columbia" },
    ] },
    { id: "notes", title: "Notes & focus", color: "#7c66dc", lede: "Keep ideas, remember what you read.", items: [
      { name: "Obsidian", url: "https://obsidian.md", note: "Linked Markdown notes stored on your computer." },
      { name: "Notion", url: "https://www.notion.so", note: "Notes, databases and lab wikis." },
      { name: "Anki", url: "https://apps.ankiweb.net", note: "Spaced-repetition flashcards." },
      { name: "Logseq", url: "https://logseq.com", note: "Open-source outliner for research notes." },
      { name: "Forest", url: "https://www.forestapp.cc", note: "Stay off your phone while you work." },
    ] },
    { id: "present", title: "Present & posters", color: "#c2298a", lede: "Talks, posters and slides.", items: [
      { name: "Canva", url: "https://www.canva.com", note: "Posters and slides from templates." },
      { name: "Beamer on Overleaf", url: "https://www.overleaf.com/learn/latex/Beamer", note: "LaTeX slides that match your paper." },
      { name: "Better Poster", url: "https://osf.io/ef53g/", note: "A cleaner layout for academic posters." },
      { name: "Excalidraw", url: "https://excalidraw.com", note: "Hand-drawn style diagrams for talks." },
      { name: "Speaker Deck", url: "https://speakerdeck.com", note: "Share your slides online." },
    ] },
    { id: "columbia", title: "Columbia research support", color: "#1f4e8c", lede: "Help on campus, free for students.", items: [
      { name: "Undergraduate Research & Fellowships", url: "https://www.college.columbia.edu/urf", note: "Find research positions and summer programs.", tag: "Columbia" },
      { name: "Research Computing", url: "https://www.cuit.columbia.edu/research-computing", note: "Shared HPC clusters for heavy computation.", tag: "Columbia" },
      { name: "Library Research Help", url: "https://library.columbia.edu/services/askus.html", note: "Ask a librarian, by chat or appointment.", tag: "Columbia" },
      { name: "Research Data Services", url: "https://library.columbia.edu/services/research-data-services.html", note: "Help with data, GIS and statistics software.", tag: "Columbia" },
      { name: "Columbia IRB", url: "https://research.columbia.edu/institutional-review-board", note: "Approval for research with human participants.", tag: "Columbia" },
    ] },
    { id: "funding", title: "Funding & fellowships", color: "#a18072", lede: "Money for research and graduate study.", items: [
      { name: "NSF GRFP", url: "https://www.nsfgrfp.org", note: "US graduate research fellowship." },
      { name: "Fulbright", url: "https://us.fulbrightonline.org", note: "Research and study abroad." },
      { name: "ProFellow", url: "https://www.profellow.com", note: "Searchable database of fellowships." },
      { name: "GitHub Student Pack", url: "https://education.github.com/pack", note: "Free developer tools for students." },
      { name: "Pivot-RP", url: "https://pivot.proquest.com", note: "Funding database with Columbia access.", tag: "Columbia" },
      { name: "Grants.gov", url: "https://www.grants.gov", note: "US federal grant opportunities." },
      { name: "NIH RePORTER", url: "https://reporter.nih.gov", note: "See what NIH already funds." },
      { name: "Columbia Fellowships", url: "https://www.college.columbia.edu/fellowships", note: "Advising for national fellowships.", tag: "Columbia" },
    ] },
  ];

  const METHODS = [
    {
      id: "retrieval", name: "Retrieval practice", kicker: "Strongest evidence",
      summary: "Test yourself instead of rereading. Pulling an idea out of memory is what makes it stick.",
      steps: ["Close the notes after each section.", "Write or say everything you remember, then check what you missed.", "Turn headings into questions and answer them a day later."],
      when: "Any course with material to remember: definitions, proofs, mechanisms, dates.",
      source: { label: "Roediger & Karpicke (2006), Psychological Science", url: "https://doi.org/10.1111/j.1467-9280.2006.01693.x" },
    },
    {
      id: "spacing", name: "Spaced repetition", kicker: "Strongest evidence",
      summary: "Spread the same study time over several days. Reviews just before you forget last the longest.",
      steps: ["Review new material after one day, then after three, then a week.", "Use flashcards with a scheduler (Anki) or a simple calendar.", "Shorten the gap for cards you miss, lengthen it for cards you know."],
      when: "Cumulative courses and anything you need weeks from now, not tomorrow.",
      source: { label: "Cepeda et al. (2006), Psychological Bulletin", url: "https://doi.org/10.1037/0033-2909.132.3.354" },
    },
    {
      id: "interleaving", name: "Interleaving", kicker: "Moderate evidence",
      summary: "Mix problem types in one session, so you practise choosing the method, not just running it.",
      steps: ["Gather problems from three or four recent topics.", "Shuffle them, and hide which chapter each came from.", "Before solving, name the method you will use."],
      when: "Mathematics, statistics, physics, economics problem sets.",
      source: { label: "Rohrer & Taylor (2007), Instructional Science", url: "https://doi.org/10.1007/s11251-007-9015-8" },
    },
    {
      id: "explain", name: "Self-explanation", kicker: "Moderate evidence",
      summary: "Explain each step to yourself: why it follows and how it links to what you know. Also known as the Feynman technique.",
      steps: ["Pick one concept and explain it on a blank page in plain words.", "Where you stall or use jargon, go back to the source.", "Simplify the explanation until a first-year student would follow it."],
      when: "Worked examples, proofs, and dense readings.",
      source: { label: "Chi et al. (1994), Cognitive Science", url: "https://doi.org/10.1207/s15516709cog1803_3" },
    },
    {
      id: "three-pass", name: "Three-pass reading", kicker: "For research papers",
      summary: "Read a paper three times at three depths, and stop as soon as you know enough.",
      steps: ["Pass 1 (5–10 min): title, abstract, headings, conclusion. Decide whether to go on.", "Pass 2 (up to an hour): figures, main argument, references to follow up. Skip proofs.", "Pass 3: rebuild the work yourself, challenging every assumption."],
      when: "Literature reviews, seminar readings, any paper you must present.",
      source: { label: "Keshav (2007), ACM SIGCOMM CCR", url: "https://doi.org/10.1145/1273445.1273458" },
    },
    {
      id: "cornell", name: "Cornell notes", kicker: "Note-taking",
      summary: "Split the page into notes, cues and a summary, so your notes become a self-test.",
      steps: ["Take notes in the wide right column during class.", "Afterwards, write a question for each block in the left cue column.", "Cover the notes, answer the cues, and write a two-line summary at the bottom."],
      when: "Lectures and readings you will be tested on.",
      source: { label: "Pauk, How to Study in College" },
    },
    {
      id: "elaboration", name: "Elaborative interrogation", kicker: "Moderate evidence",
      summary: "Ask “why is this true?” and “how does it connect?” for each new fact.",
      steps: ["After a paragraph, ask why the claim holds.", "Answer from what you already know, then check.", "Link it to an example from another course or from life."],
      when: "Fact-heavy reading in the sciences and social sciences.",
      source: { label: "Dunlosky et al. (2013), Psychological Science in the Public Interest", url: "https://doi.org/10.1177/1529100612453266" },
    },
    {
      id: "timebox", name: "Timeboxing", kicker: "Focus",
      summary: "Work in fixed blocks with one goal each, such as 25 or 50 minutes, then stop for a short break.",
      steps: ["Write the block's one goal before you start.", "Keep the phone in another room and close unrelated tabs.", "At the end, note where you stopped so the next block starts fast."],
      when: "Long writing, problem sets and anything you have been putting off.",
      source: { label: "Cirillo, The Pomodoro Technique" },
    },
  ];

  const TUTORIALS = [
    {
      id: "read-paper", title: "Read a research paper efficiently", level: "Beginner", minutes: 8,
      summary: "Get the point of a paper in ten minutes, and know when to go deeper.",
      steps: [
        ["Start at the edges", "Read the title, abstract, figure captions and conclusion first. Write the paper's claim in one sentence."],
        ["Decide", "Is it relevant, credible and new to you? If not, cite it from the abstract and move on."],
        ["Read the argument", "On the second pass, follow the figures and the main line of reasoning. Mark terms and references to look up."],
        ["Question it", "What is assumed? What data is missing? Would the result survive a different sample or method?"],
        ["Keep a record", "Save it to Zotero with a three-line note: claim, method, and your doubt."],
      ],
      links: [],
    },
    {
      id: "lit-review", title: "Write a literature review", level: "Intermediate", minutes: 12,
      summary: "Turn a pile of papers into an argument about what is known and what is not.",
      steps: [
        ["Scope the question", "Write the question the review answers and the years, fields and kinds of study it covers."],
        ["Search in a loop", "Search two databases, then follow references backward and “cited by” forward from the best papers."],
        ["Build a matrix", "One row per paper; columns for question, data, method, finding and limits. Patterns appear in the columns."],
        ["Organise by theme", "Group by debate or finding, not by paper. Each paragraph makes a point and cites several sources."],
        ["End with the gap", "Close by naming what the literature has not settled. That gap is the reason for your own work."],
      ],
      links: [{ label: "Zotero", url: "https://www.zotero.org" }, { label: "Connected Papers", url: "https://www.connectedpapers.com" }],
    },
    {
      id: "zotero", title: "Set up Zotero in 15 minutes", level: "Beginner", minutes: 6,
      summary: "Collect sources from the browser and cite them in any document.",
      steps: [
        ["Install", "Install Zotero and the Zotero Connector for your browser, then create a free account so your library syncs."],
        ["Save from the page", "On an article page, click the Connector. Zotero saves the metadata and the PDF when it can reach it."],
        ["Organise", "Make one collection per project, and add tags for themes."],
        ["Cite", "Install the Word or Google Docs plugin, choose a style (APA, Chicago…), and insert citations as you write."],
        ["Check", "Before you submit, look over the generated bibliography for missing authors or years."],
      ],
      links: [{ label: "Zotero", url: "https://www.zotero.org" }],
    },
    {
      id: "latex", title: "Start with LaTeX on Overleaf", level: "Beginner", minutes: 10,
      summary: "Typeset a paper with equations, figures and references without installing anything.",
      steps: [
        ["Start from a template", "In Overleaf, choose New Project → Templates, and pick an article or the journal you are aiming for."],
        ["Learn five commands", "\\section{}, \\textbf{}, \\begin{itemize}, $…$ for inline math and \\begin{equation} for numbered math."],
        ["Add a figure", "Upload the image, then wrap \\includegraphics in a figure environment with \\caption and \\label."],
        ["Cite", "Export a .bib file from Zotero, upload it, and use \\cite{key} with \\bibliography{}."],
        ["Fix errors early", "Recompile often. The first error in the log is the one to fix."],
      ],
      links: [{ label: "Overleaf", url: "https://www.overleaf.com" }],
    },
    {
      id: "abstract", title: "Write an abstract", level: "Beginner", minutes: 5,
      summary: "Five sentences that tell a reader whether to read the rest.",
      steps: [
        ["Context", "One sentence on the problem and why it matters."],
        ["Gap", "What is not yet known or solved."],
        ["What you did", "Your data and method, concretely."],
        ["What you found", "The main result, with a number if you have one."],
        ["So what", "What the result changes, and for whom."],
      ],
      links: [],
    },
    {
      id: "poster", title: "Design a research poster", level: "Intermediate", minutes: 7,
      summary: "A poster is read from two metres away in under a minute. Design for that.",
      steps: [
        ["One message", "Write the takeaway as the title, as a full sentence."],
        ["Big figures, few words", "Let one or two charts carry the result. Keep body text to about 300 words."],
        ["Read top-left to bottom-right", "Arrange columns in reading order: question, method, result, implication."],
        ["Type size", "Title around 90 pt, headings about 40 pt, body at least 24 pt."],
        ["Add a QR code", "Link the paper, code or data for anyone who wants more."],
      ],
      links: [],
    },
    {
      id: "journal", title: "Choose a journal for your paper", level: "Advanced", minutes: 9,
      summary: "Match your paper to a journal that reads, reviews and indexes it properly.",
      steps: [
        ["Look at your references", "Journals you cite often are where your readers already are."],
        ["Check scope and fit", "Read the aims and scope, and a few recent articles. Is your paper the same kind of work?"],
        ["Check standing", "Look up the quartile on SCImago and the h-index in the Journal finder. Q1 is not always the right target."],
        ["Check it is real", "Use Think. Check. Submit. Be wary of journals that email you, promise fast acceptance, or hide their fees."],
        ["Check the cost", "Note any article processing charge (APC). Many have waivers, or your library may cover them."],
      ],
      links: [{ label: "Journal finder", section: "journals" }, { label: "Think. Check. Submit.", url: "https://thinkchecksubmit.org" }],
    },
  ];

  const GUIDELINES = [
    ["Post your own work", "Submit only work you wrote or helped write. List every co-author, and make sure each has agreed to the posting."],
    ["Be honest about data and results", "Never fabricate, falsify or selectively report data. Say what you did, including what did not work."],
    ["Disclose AI assistance", "If AI tools helped write text, code or analysis, say which tools you used and for what. You are responsible for every claim."],
    ["Cite generously", "Credit every idea, dataset, figure and piece of code you build on. Paraphrase without a citation is still plagiarism."],
    ["Respect academic integrity", "Don't post graded assignments, exam answers or solution sets that current students could copy. Post course projects only once grading is finished, and when your instructor allows it."],
    ["Protect people in your research", "Remove anything that could identify research participants. Work with human subjects needs the relevant ethics (IRB) approval."],
    ["Review the work, not the person", "Reviews are signed, specific and constructive: say what works, what does not, and how to fix it. No personal attacks, ever."],
    ["Choose a licence", "Work is shared under CC BY 4.0 unless you pick another licence. You keep your copyright and can still publish in a journal."],
    ["Correct and withdraw openly", "Post a new version to fix mistakes; earlier versions stay visible. A withdrawal leaves a notice saying why."],
    ["Report problems", "Report plagiarism, data concerns or abuse from the item's menu. Moderators review every report."],
  ];

  const ARCHIVE_FEATURES = [
    ["Preprints", "Post a paper, thesis chapter or working paper with a permanent link and a version history."],
    ["Course projects", "Show off a finished project with its abstract, poster, slides, code and data."],
    ["Built-in PDF reader", "Read submissions in the page, with an outline, search, and highlights tied to review comments."],
    ["Open review", "Signed, structured reviews (summary, strengths, concerns, a score), and authors can reply."],
  ];

  const JOURNAL_FIELDS = ["Economics", "Computer science", "Political science", "Psychology", "Statistics", "Public health", "Sociology", "Finance", "Physics", "Neuroscience"];

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ext = (url, label, cls = "") => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  const arrow = '<svg class="sch-ext" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2h6v6M10 2 3 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const sectionFromPath = (pathname) => {
    const parts = String(pathname || "").split("/").filter(Boolean);
    if ((parts[0] || "").toLowerCase() !== "scholar") return null;
    const slug = (parts[1] || "").toLowerCase();
    return (SECTIONS.find((s) => s.slug === slug) || SECTIONS[0]).id;
  };

  let current = sectionFromPath(location.pathname) || "stacks";
  let host = null;
  let query = "";
  const journals = { q: "", sort: "relevance", oa: false, results: null, loading: false, error: "", total: 0, seq: 0 };

  const sectionOf = (id) => SECTIONS.find((s) => s.id === id) || SECTIONS[0];
  const pathOf = (id) => { const s = sectionOf(id); return s.slug ? `/scholar/${s.slug}/` : "/scholar/"; };

  /* Flat icon tiles: a tinted square with a line glyph in the item's colour. */
  const GLYPH = {
    sigma: "M17 5H7l6 7-6 7h10",
    chat: "M4 5h16v11H9l-5 4z M8 9h8 M8 12.5h5",
    image: "M4 5h16v14H4z M4 15.5l4.5-4.5 4 4 3-3 4.5 4.5 M15.5 8.6a.9.9 0 1 0 0 .1",
    target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z M12 11.4a.6.6 0 1 0 0 1.2.6.6 0 0 0 0-1.2z",
    robot: "M6 9h12v9H6z M12 5.5V9 M12 3.6a.9.9 0 1 0 0 .1 M9.5 13v.5 M14.5 13v.5 M3.5 12v3 M20.5 12v3",
    shield: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z M9 12l2 2 4-4",
    chip: "M7 7h10v10H7z M10 10h4v4h-4z M9.5 3v4 M14.5 3v4 M9.5 17v4 M14.5 17v4 M3 9.5h4 M3 14.5h4 M17 9.5h4 M17 14.5h4",
    dna: "M7 3c0 6 10 6 10 9s-10 3-10 9 M17 3c0 6-10 6-10 9s10 3 10 9 M8.5 6.5h7 M8.5 17.5h7",
    atom: "M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z M12 3c2.5 0 4.5 4 4.5 9s-2 9-4.5 9-4.5-4-4.5-9 2-9 4.5-9z M4.2 7.5c1.2-2.2 5.7-1.5 10 1s7 6.3 5.8 8.5-5.7 1.5-10-1-7-6.3-5.8-8.5z",
    dag: "M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M18 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M12 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M8 6h8 M7 8l4 8 M17 8l-4 8",
    lock: "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3 M12 14.5v2.5",
    brain: "M12 5a3 3 0 0 0-5.6-1.4A3 3 0 0 0 4 8a3 3 0 0 0 .5 5A3 3 0 0 0 7 18a3 3 0 0 0 5 1.5z M12 5a3 3 0 0 1 5.6-1.4A3 3 0 0 1 20 8a3 3 0 0 1-.5 5A3 3 0 0 1 17 18a3 3 0 0 1-5 1.5",
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M16 16l4.5 4.5",
    upload: "M6 3h9l4 4v14H6z M15 3v4h4 M12.5 17v-6 M10 13.5l2.5-2.5 2.5 2.5",
    bookmark: "M7 3h10v18l-5-4-5 4z",
    pen: "M4 20l1-4L16 5l3 3L8 19z M14 7l3 3",
    graph: "M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M18 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M9 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M8 6.4l8 1.6 M6.5 8l2 8 M16.5 10.5l-6 6",
    database: "M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6 M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3",
    send: "M21 3L3 10.5l7 2.5 2.5 7z M10 13l11-10",
    refresh: "M20 11a8 8 0 1 0-2.3 5.7 M20 4v7h-7",
    calendar: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4 M8 14h3",
    shuffle: "M3 7h4l10 10h4 M3 17h4l3-3 M14 10l3-3h4 M18 4l3 3-3 3 M18 14l3 3-3 3",
    bubble: "M4 5h16v11h-7l-5 4v-4H4z",
    layers: "M12 3l9 5-9 5-9-5z M3 13l9 5 9-5",
    layout: "M4 4h16v16H4z M9 4v12 M4 16h16",
    question: "M9.2 9a2.9 2.9 0 1 1 4 2.7c-.7.3-1.2.9-1.2 1.7V15 M12 18.3v.2",
    timer: "M12 8v5l3 2 M12 4.5a8.2 8.2 0 1 0 0 16.4 8.2 8.2 0 0 0 0-16.4z M10 2.5h4",
    book: "M3 5c3-1 6-1 9 1v14c-3-2-6-2-9-1z M21 5c-3-1-6-1-9 1v14c3-2 6-2 9-1z",
    code: "M8 8l-4 4 4 4 M16 8l4 4-4 4 M13.5 5l-3 14",
    text: "M4 6h16 M4 10h16 M4 14h10 M4 18h12",
    frame: "M4 4h16v16H4z M8 8h8v5H8z M8 16h5",
    grid: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
    chart: "M4 20V11 M10 20V5 M16 20v-6 M21 20H3",
    bulb: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z",
    play: "M4 5h16v14H4z M10 9l5 3-5 3z",
    flag: "M5 21V4 M5 4h11l-2 4 2 4H5",
    trend: "M3 17l6-6 4 4 8-8 M15 7h6v6",
    smile: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8.5 14c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2 M9 9.5h.01 M15 9.5h.01",
    scale: "M12 3v18 M6 21h12 M4 7h16 M7 7l-3 7h6z M17 7l-3 7h6z",
    users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21c0-4 3-6 7-6s7 2 7 6 M17 11a3 3 0 1 0 0-6 M22 21c0-3-2-5-5-5.5",
    scroll: "M7 3h11v14a4 4 0 0 1-4 4H7a3 3 0 0 1 0-6h7 M7 15V3",
    column: "M4 21h16 M4 3h16 M5 6h14 M7 6v15 M12 6v15 M17 6v15",
    quote: "M5 11h5v5H5z M5 11c0-3 1.5-5 4-6 M14 11h5v5h-5z M14 11c0-3 1.5-5 4-6",
    palette: "M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 2-1 3-1c2 0 4-1 4-4 0-4-4-8-9-8z M7.5 11h.01 M10 7h.01 M15 7h.01",
    pentool: "M12 3l7 7-7 11-7-11z M12 3v8 M12 11a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  };
  const glyph = (g) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPH[g] || GLYPH.grid}"/></svg>`;
  const tile = (g, color, size = "") => `<span class="sch-ico${size ? ` ${size}` : ""}" style="--c:${color}">${glyph(g)}</span>`;
  const mono = (name, color) => `<span class="sch-ico is-mono" style="--c:${color}">${esc(String(name).replace(/^the\s+/i, "").charAt(0).toUpperCase())}</span>`;

  const SECTION_STYLE = {
    overview: ["grid", "#64748b"], stacks: ["layers", "#ee6f2d"], resources: ["search", "#3e63dd"], methods: ["bulb", "#30a46c"],
    tutorials: ["book", "#8e4ec6"], journals: ["chart", "#0090c0"], archive: ["database", "#12a594"], guidelines: ["shield", "#e5484d"],
  };
  const FIELD_STYLE = {
    foundations: ["sigma", "#64748b"], llm: ["chat", "#ee6f2d"], generative: ["image", "#d6409f"], rl: ["target", "#12a594"],
    robotics: ["robot", "#3e63dd"], safety: ["shield", "#e5484d"], systems: ["chip", "#8e4ec6"], bio: ["dna", "#30a46c"],
    quantum: ["atom", "#0090c0"], causal: ["dag", "#ad7f58"], crypto: ["lock", "#c27c0e"], neuro: ["brain", "#6e56cf"],
    econ: ["trend", "#0f8a5f"], psych: ["smile", "#d6409f"], polisci: ["scale", "#3e63dd"], sociology: ["users", "#e5484d"],
    history: ["scroll", "#a0612e"], philosophy: ["column", "#64748b"], literature: ["quote", "#8e4ec6"],
    art: ["palette", "#ee6f2d"], design: ["pentool", "#12a594"],
  };
  const GROUP_STYLE = {
    find: ["search", "#3e63dd"], preprints: ["upload", "#ee6f2d"], cite: ["bookmark", "#30a46c"], write: ["pen", "#8e4ec6"],
    map: ["graph", "#0090c0"], share: ["database", "#12a594"], publish: ["send", "#e5484d"],
  };
  const METHOD_STYLE = {
    retrieval: ["refresh", "#ee6f2d"], spacing: ["calendar", "#3e63dd"], interleaving: ["shuffle", "#12a594"], explain: ["bubble", "#8e4ec6"],
    "three-pass": ["layers", "#d6409f"], cornell: ["layout", "#0090c0"], elaboration: ["question", "#c27c0e"], timebox: ["timer", "#e5484d"],
  };
  const TUTORIAL_STYLE = {
    "read-paper": ["book", "#ee6f2d"], "lit-review": ["layers", "#3e63dd"], zotero: ["bookmark", "#30a46c"], latex: ["code", "#8e4ec6"],
    abstract: ["text", "#0090c0"], poster: ["frame", "#d6409f"], journal: ["send", "#e5484d"],
  };
  const styled = (map, id) => { const c = map === FIELD_STYLE ? mapColorOf(id) : "#64748b"; return map[id] ? [map[id][0], c !== "#64748b" ? c : map[id][1]] : ["grid", c]; };
  const mapColorOf = (id) => {
    for (const [, color, groups] of MAP_AREAS) for (const [, majors] of groups) for (const [name, stack] of majors) if ((stack || slug(name)) === id) return color;
    return "#64748b";
  };

  /* Research stacks: fields across every area, four levels each (data in scholar-stacks.js). */
  const STACKS = () => (window.ScholarStacks || []).map((f, i) => [f, i]).sort((a, b) => areaIdx(a[0]) - areaIdx(b[0]) || a[1] - b[1]).map(([f]) => f);
  const AREA_ORDER = { llm: 0, generative: 0, rl: 0, robotics: 0, safety: 0, systems: 0, crypto: 0, foundations: 1, causal: 1, quantum: 1, bio: 1, neuro: 1 };
  const AREA_NAMES = ["Computing & AI", "Mathematics & natural sciences", "Engineering", "Social sciences", "Humanities", "Arts & design"];
  const areaIdx = (f) => f.area != null ? AREA_NAMES.indexOf(f.area) : AREA_ORDER[f.id] ?? 0;
  const LEVELS = [
    ["L1", "Foundations", "Years 1–2"],
    ["L2", "Core", "Upper-level · Master's"],
    ["L3", "Graduate", "PhD coursework"],
    ["L4", "Frontier", "Open research · 2025–26"],
  ];
  let stackField = null;
  let stackTab = "roadmap";
  const paperCount = (field) => field.levels.reduce((n, l) => n + l.r.length, 0);
  const stackTabs = (field) => `
      <div class="sch-stack-tabs" role="tablist">
        ${[["roadmap", "Roadmap", field.levels.length], ["papers", "Papers & books", paperCount(field)]].map(([id, label, n]) => `
          <button type="button" role="tab" data-sch-stack-tab="${id}" aria-selected="${stackTab === id}" class="${stackTab === id ? "is-active" : ""}">${label}<span>${n}</span></button>`).join("")}
      </div>`;
  const refUrl = (ref, title) => !ref
    ? `https://scholar.google.com/scholar?q=${encodeURIComponent(title)}`
    : ref.startsWith("arxiv:") ? `https://arxiv.org/abs/${ref.slice(6)}`
      : ref.startsWith("doi:") ? `https://doi.org/${ref.slice(4)}` : ref;
  const fieldTile = (field, size = "") => tile(...styled(FIELD_STYLE, field.id), size);
  const block = (g, label, html) => `<div class="sch-block"><p class="sch-block-label">${glyph(g)}${label}</p>${html}</div>`;

  /* Real product logos: each tool or site is shown with its own icon, fetched from the site's
     favicon. A logo that fails to load falls back to the tool's initial. */
  const TOOL_DOMAINS = {
    "python": "python.org", "numpy": "numpy.org", "jupyter": "jupyter.org", "git": "git-scm.com", "latex": "latex-project.org",
    "scipy": "scipy.org", "pandas": "pandas.pydata.org", "r": "r-project.org", "c/c++": "isocpp.org", "c": "isocpp.org", "c++": "isocpp.org",
    "linux shell": "kernel.org", "linux": "kernel.org", "gdb": "gnu.org", "make": "gnu.org",
    "jax": "jax.readthedocs.io", "jax/xla": "jax.readthedocs.io", "jax pallas": "jax.readthedocs.io", "julia": "julialang.org", "sympy": "sympy.org",
    "pot (python optimal transport)": "pythonot.github.io",
    "pytorch": "pytorch.org", "pytorch fsdp": "pytorch.org", "pytorch profiler": "pytorch.org", "torchvision": "pytorch.org",
    "hugging face": "huggingface.co", "hugging face transformers": "huggingface.co", "datasets": "huggingface.co", "trl": "huggingface.co",
    "peft": "huggingface.co", "timm": "huggingface.co", "hugging face diffusers": "huggingface.co", "diffusers": "huggingface.co", "lerobot": "huggingface.co",
    "weights & biases": "wandb.ai", "deepspeed": "deepspeed.ai", "megatron-lm": "nvidia.com", "vllm": "vllm.ai", "triton": "triton-lang.org",
    "sglang": "github.com", "lm-evaluation-harness": "eleuther.ai", "opencv": "opencv.org", "pytorch lightning": "lightning.ai",
    "nerfstudio": "nerf.studio", "gsplat": "github.com", "xformers": "github.com", "flashattention": "github.com",
    "jax / pytorch at multi-gpu scale": "pytorch.org",
    "gymnasium": "farama.org", "pettingzoo": "farama.org", "stable-baselines3": "stable-baselines3.readthedocs.io", "cleanrl": "docs.cleanrl.dev",
    "rllib": "ray.io", "mujoco": "mujoco.org", "mujoco mjx": "mujoco.org", "verl": "github.com", "openrlhf": "github.com", "swe-bench harness": "swebench.com",
    "ros 2": "ros.org", "arduino": "arduino.cc", "moveit": "moveit.ai", "gazebo": "gazebosim.org", "pybullet": "pybullet.org",
    "isaac lab": "nvidia.com", "drake": "drake.mit.edu", "openvla": "openvla.github.io",
    "inspect": "inspect.aisi.org.uk", "transformerlens": "github.com", "nnsight": "nnsight.net", "saelens": "github.com",
    "cuda": "nvidia.com", "nsight": "nvidia.com", "nccl": "nvidia.com", "cutlass": "nvidia.com", "docker": "docker.com", "slurm": "schedmd.com",
    "biopython": "biopython.org", "blast": "ncbi.nlm.nih.gov", "rdkit": "rdkit.org", "pytorch geometric": "pyg.org", "scanpy": "scverse.org",
    "openmm": "openmm.org", "colabfold": "github.com", "esm": "evolutionaryscale.ai", "rfdiffusion": "bakerlab.org", "proteinmpnn": "bakerlab.org",
    "boltz": "github.com", "openfold": "github.com",
    "qiskit": "ibm.com", "cirq": "quantumai.google", "pennylane": "pennylane.ai", "stim": "github.com", "pymatching": "github.com",
    "qutip": "qutip.org", "sinter": "github.com",
    "tidyverse": "tidyverse.org", "statsmodels": "statsmodels.org", "r fixest": "r-project.org", "stata": "stata.com", "dowhy": "pywhy.org",
    "econml": "pywhy.org", "doubleml": "doubleml.org", "stan": "mc-stan.org", "pymc": "pymc.io", "did": "r-project.org", "synthdid": "r-project.org",
    "mapie": "github.com", "causalml": "github.com",
    "openssl": "openssl.org", "wireshark": "wireshark.org", "libsodium": "libsodium.org", "ghidra": "ghidra-sre.org", "sagemath": "sagemath.org",
    "circom": "iden3.io", "arkworks": "arkworks.rs", "openfhe": "openfhe.org", "tamarin": "tamarin-prover.com", "liboqs": "openquantumsafe.org",
    "risc zero": "risczero.com", "sp1": "succinct.xyz", "garak": "github.com",
    "matplotlib": "matplotlib.org", "mne-python": "mne.tools", "nilearn": "nilearn.github.io", "brian2": "briansimulator.org",
    "ipums": "ipums.org", "dynare": "dynare.org", "fixest": "r-project.org", "eviews": "eviews.com", "fred": "stlouisfed.org",
    "psychopy": "psychopy.org", "jspsych": "jspsych.org", "jasp": "jasp-stats.org", "prolific": "prolific.com", "qualtrics": "qualtrics.com",
    "lme4": "r-project.org", "qgis": "qgis.org", "nvivo": "lumivero.com", "atlas.ti": "atlasti.com", "networkx": "networkx.org", "gephi": "gephi.org",
    "zotero": "zotero.org", "omeka": "omeka.org", "tropy": "tropy.org", "voyant tools": "voyant-tools.org", "transkribus": "transkribus.org",
    "philpapers": "philpapers.org", "stanford encyclopedia of philosophy": "plato.stanford.edu", "lean": "lean-lang.org",
    "antconc": "laurenceanthony.net", "praat": "praat.org", "elan": "mpi.nl", "spacy": "spacy.io", "nltk": "nltk.org", "mallet": "umass.edu",
    "iiif": "iiif.io", "imagej": "imagej.net", "figma": "figma.com", "blender": "blender.org", "p5.js": "p5js.org", "processing": "processing.org",
    "touchdesigner": "derivative.ca", "unity": "unity.com", "arcgis": "arcgis.com", "palladio": "stanford.edu", "recogito": "recogito.pelagios.org",
    "nwb": "nwb.org", "dandi": "dandiarchive.org", "suite2p": "github.com", "cave / connectome tools": "github.com",
  };
  const DOI_DOMAINS = { "10.1038": "nature.com", "10.1126": "science.org", "10.1145": "acm.org", "10.1037": "apa.org", "10.1177": "sagepub.com", "10.1111": "wiley.com", "10.1007": "springer.com", "10.1207": "wiley.com" };
  const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
  const toolDomain = (name) => TOOL_DOMAINS[String(name).trim().toLowerCase()] || "";
  const refDomain = (ref) => !ref ? "scholar.google.com"
    : ref.startsWith("arxiv:") ? "arxiv.org"
      : ref.startsWith("doi:") ? DOI_DOMAINS[ref.slice(4).split("/")[0]] || "doi.org" : hostOf(ref);
  const favicon = (domain) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  const logo = (domain, name, size = "") => {
    const letter = esc(String(name).replace(/^(the|a)\s+/i, "").replace(/[^a-z0-9]/gi, "").charAt(0).toUpperCase() || "•");
    return domain
      ? `<span class="sch-logo${size ? ` ${size}` : ""}" data-letter="${letter}"><img src="${favicon(domain)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" /></span>`
      : `<span class="sch-logo is-fallback${size ? ` ${size}` : ""}" data-letter="${letter}"></span>`;
  };
  const toolChip = (name) => `<span class="sch-tool">${logo(toolDomain(name), name, "is-xs")}${esc(name)}</span>`;
  function fieldTools(field) {
    const seen = new Set();
    const out = [];
    for (const level of field.levels.slice(1)) {
      for (const name of level.s.split(",").map((s) => s.trim())) {
        const domain = toolDomain(name);
        if (!domain || domain === "github.com" || seen.has(domain)) continue;
        seen.add(domain);
        out.push(`<span title="${esc(name)}">${logo(domain, name, "is-xs")}</span>`);
        if (out.length === 4) return out.join("");
      }
    }
    return out.join("");
  }

  /* ===== Real courses: each field's roadmap lists this term's Columbia courses =====
     Courses come from the app's catalog for the current term (window.AntivergilCatalog). A field
     matches a course by keywords in its title (strong) or description (weak), helped by the
     departments that usually teach it. The course number places it on a level of the ladder:
     1000–2000 Foundations, 3000 Core, 4000–5000 Graduate, 6000+ Frontier. */
  const COURSE_RULES = {
    foundations: ["MATH STAT COMS", "linear algebra|probability|calculus|discrete math|optimization|real analysis|mathematics for machine learning|numerical"],
    llm: ["COMS QMSS LING", "language model|natural language|\\bnlp\\b|artificial intelligence|machine learning|deep learning"],
    generative: ["COMS", "generative|computer vision|deep learning|image|\\bvision\\b"],
    rl: ["COMS IEOR DROM", "reinforcement|dynamic programming|decision making|artificial intelligence|\\bagents?\\b"],
    robotics: ["COMS", "robot|control|artificial intelligence|embodied"],
    safety: ["COMS PHIL", "responsible ai|ethic.{0,20}\\bai\\b|\\bai\\b.{0,20}ethic|safety|interpretab|fairness|alignment"],
    systems: ["COMS", "operating system|distributed|parallel|cloud|compiler|computer architecture|systems"],
    bio: ["BINF BIOL CHEM COMS", "computational biology|bioinformatic|genom|protein|machine learning for health"],
    quantum: ["PHYS CHEM COMS", "quantum"],
    causal: ["STAT QMSS ECON", "causal|statistic|econometric|regression|probability|inference|bayesian"],
    crypto: ["COMS", "security|cryptograph|privacy"],
    neuro: ["NBHV NSBV PSYC BIOL", "neuro|brain|neural"],
    econ: ["ECON BUEC", "econom"],
    psych: ["PSYC COGS", "psycholog|cognit|behavio"],
    polisci: ["POLS", "politic|government|democra|election"],
    sociology: ["SOCI QMSS", "sociolog|social network|inequal|computational social|society"],
    history: ["HIST", "histor"],
    philosophy: ["PHIL", "philosoph|ethics|logic|metaphysic|epistemolog"],
    literature: ["ENGL CPLS LING FREN SPAN GERM ITAL", "literature|linguistic|poetry|novel|syntax|semantic"],
    art: ["AHIS", "\\bart\\b|visual|painting"],
    design: ["COMS", "user interface|interaction design|human.computer|\\bhci\\b|user experience|visualization"],
    "computer-vision": ["COMS", "computer vision|image|\\bvision\\b"],
    "speech-and-audio": ["COMS LING MUSI", "speech|audio|sound|phonetic"],
    "algorithms-and-theory": ["COMS MATH", "algorithm|complexity|theory of computation|discrete math|computability"],
    "programming-languages": ["COMS", "programming language|compiler|functional programming"],
    databases: ["COMS", "database|data management|\\bsql\\b"],
    "networks-and-distributed": ["COMS", "network|distributed|cloud"],
    "computer-graphics": ["COMS", "graphics|animation|rendering"],
    "recommender-systems": ["COMS", "recommend|information retrieval|search engine|personaliz"],
    "autonomous-vehicles": ["COMS", "autonomous|vehicle"],
    "pure-mathematics": ["MATH", "algebra|topology|analysis|number theory|geometry|\\blogic\\b"],
    "applied-mathematics": ["MATH", "differential equation|applied math|numerical|dynamical system"],
    "operations-research": ["IEOR DROM", "optimization|operations research|stochastic|supply chain|queue|simulation"],
    physics: ["PHYS", "physics|mechanics|electromagnet|thermodynamic"],
    astrophysics: ["ASTR PHYS", "astro|cosmolog|galax|stellar|planet"],
    chemistry: ["CHEM", "chemistry"],
    "materials-science": ["CHEM PHYS", "material|polymer|solid state"],
    genomics: ["BIOL BINF", "genom|genetic|sequenc"],
    "ecology-and-evolution": ["EEEB BIOL", "ecolog|evolution|biodiversity|conservation"],
    "public-health": ["BINF NUTR SDEV", "public health|epidemiolog|nutrition|global health"],
    "climate-science": ["EESC SDEV", "climate|atmospher|carbon"],
    "earth-science": ["EESC", "earth|geolog|seismo|hydrolog"],
    oceanography: ["EESC", "ocean|marine"],
    "electrical-engineering": ["", "circuit|electrical|embedded"],
    "signal-processing": ["", "signal processing|image processing"],
    semiconductors: ["", "semiconductor|device physics"],
    "mechanical-engineering": ["", "mechanical|fluid mechanics|thermodynamic"],
    "civil-engineering": ["", "civil engineering|structural|infrastructure"],
    aerospace: ["", "aerospace|aerodynamic|orbital"],
    "energy-systems": ["SDEV EESC", "energy|renewable"],
    "biomedical-engineering": ["", "biomedical|medical device|biomechanic|tissue engineering"],
    "chemical-engineering": ["", "chemical engineering|process design"],
    finance: ["FINC BUEC", "financ|asset pricing|investment|banking"],
    management: ["DROM BUSI", "management|strategy|leadership|organization"],
    marketing: ["", "marketing|consumer|brand"],
    "cognitive-science": ["COGS PSYC LING", "cognit|\\bmind\\b|perception"],
    education: ["EDUC", "educat|teaching|schools?\\b"],
    anthropology: ["ANTH", "anthropolog|ethnograph"],
    law: ["POLS", "\\blaw\\b|legal|constitution|human rights"],
    "public-policy": ["POLS SDEV", "public policy|policy analysis|\\bpolicy\\b"],
    "urban-studies": ["URBS", "urban|\\bcit(y|ies)\\b|housing"],
    "intl-relations": ["POLS", "international|foreign policy|\\bwar\\b|global"],
    archaeology: ["ANTH CLCV", "archaeolog"],
    classics: ["CLCV GREK LATN CLEN", "greek|latin|classic|ancient|roman"],
    "religious-studies": ["RELI", "religio|buddhis|christian|islam|jewish|sacred"],
    "comparative-lit": ["CPLS", "comparative|world literature"],
    "translation-studies": ["CPLS LING", "translation"],
    "east-asian-studies": ["EAAS HSEA CHNS JPNS KORN TIBT", "china|chinese|japan|korea|east asia|tibet"],
    "studio-art": ["", "studio|painting|drawing|sculpture"],
    photography: ["", "photograph"],
    "film-and-media": ["", "\\bfilm|cinema|\\bmedia\\b|television"],
    architecture: ["AHIS", "architect"],
    "graphic-design": ["", "graphic design|typograph|visual design"],
    "game-design": ["COMS", "\\bgames?\\b"],
    music: ["MUSI", "music|composition|harmony"],
    "theatre-and-dance": ["", "theat(re|er)|\\bdance|perform"],
  };
  const SKIP_TYPES = /RECITATION|LABORATORY|INDEPENDENT|TEACHING|STUDENT TEAC|INTERNSHIP|TUTORIAL|DISCUSSION|FIELD WORK|CONVERSATION|PRACTICA/;
  const LEVEL_NAMES = ["Foundations", "Core", "Graduate", "Frontier"];
  const courseLevel = (code) => {
    const m = String(code).match(/\b([A-Z]{1,2})(\d)\d{2,3}\b/);
    if (!m) return 1;
    const d = Number(m[2]);
    if (m[1] === "B") return d >= 9 ? 3 : 2;
    return d <= 2 ? 0 : d === 3 ? 1 : d <= 5 ? 2 : 3;
  };
  const courseCache = { src: null, uniq: [], byField: new Map(), byCourse: null };
  function catalogCourses() {
    const cat = window.AntivergilCatalog?.();
    const list = Array.isArray(cat?.courses) ? cat.courses : [];
    if (list !== courseCache.src) {
      courseCache.src = list;
      courseCache.byField = new Map();
      courseCache.byCourse = null;
      // One entry per course code; prefer a lecture with open seats.
      const by = new Map();
      for (const c of list) {
        if (!c?.code || SKIP_TYPES.test(c.type || "")) continue;
        const prev = by.get(c.code);
        const open = (x) => Number(x.capacity) > 0 && Number(x.enrolled) < Number(x.capacity);
        if (!prev) by.set(c.code, { ...c, sections: 1 });
        else { prev.sections++; if (!open(prev) && open(c)) by.set(c.code, { ...c, sections: prev.sections }); }
      }
      courseCache.uniq = [...by.values()];
    }
    // The catalog may still be loading when Scholar first draws: redraw once it arrives.
    if (!courseCache.uniq.length && !courseCache.wait) {
      let tries = 0;
      courseCache.wait = setInterval(() => {
        const ready = (window.AntivergilCatalog?.()?.courses || []).length;
        if (!ready && ++tries < 40) return;
        clearInterval(courseCache.wait);
        if (ready && host && current === "stacks") renderBody();
      }, 750);
    }
    return { term: cat?.term || "", list: courseCache.uniq };
  }
  const reWords = (name) => String(name).toLowerCase().replace(/&/g, " ").split(/[^a-z]+/).filter((w) => w.length > 3).map((w) => w.replace(/s$/, "")).join("|");
  function coursesFor(id, name) {
    const { list } = catalogCourses();
    if (!list.length) return [];
    const key = id || name;
    if (courseCache.byField.has(key)) return courseCache.byField.get(key);
    const [depts, words] = COURSE_RULES[id] || ["", reWords(name)];
    const out = [];
    if (words) {
      const re = new RegExp(words, "i"), home = new Set(depts.split(" ").filter(Boolean));
      for (const c of list) {
        const inTitle = re.test(c.title + " " + (c.subtitle || "")), inDesc = !inTitle && re.test(c.desc || ""), inDept = home.has(c.deptCode);
        if (!inTitle && !(inDesc && inDept)) continue;
        out.push({ c, score: (inTitle ? 3 : 1) + (inDept ? 2 : 0), level: courseLevel(c.code) });
      }
      const seats = (x) => Number(x.c.capacity) - Number(x.c.enrolled) || 0;
      out.sort((a, b) => b.score - a.score || seats(b) - seats(a) || a.c.code.localeCompare(b.c.code));
    }
    courseCache.byField.set(key, out);
    return out;
  }
  // Which research fields a course leads into (for the course card), strongest first.
  function fieldsForCourse(code) {
    const { list } = catalogCourses();
    if (!list.length) return [];
    if (!courseCache.byCourse) {
      courseCache.byCourse = new Map();
      for (const f of STACKS()) for (const m of coursesFor(f.id, f.name)) {
        if (m.score < 3) continue;
        const arr = courseCache.byCourse.get(m.c.code) || [];
        arr.push({ id: f.id, name: f.name, level: LEVEL_NAMES[m.level], score: m.score });
        courseCache.byCourse.set(m.c.code, arr);
      }
      for (const arr of courseCache.byCourse.values()) arr.sort((a, b) => b.score - a.score);
    }
    return (courseCache.byCourse.get(code) || []).slice(0, 4);
  }
  const niceTitle = (t) => {
    t = String(t || "").trim();
    if (t !== t.toUpperCase()) return t;
    const small = /^(a|an|and|as|at|by|for|in|of|on|or|the|to|vs?)$/;
    return t.toLowerCase().replace(/\b[a-z][a-z']*/g, (w, i) => (i && small.test(w) ? w : w[0].toUpperCase() + w.slice(1))).replace(/\b(Ai|Nlp|Ml|Hci|Us|Uk|Ii|Iii|Iv)\b/g, (w) => w.toUpperCase());
  };
  const inSchedule = (code) => (window.AntivergilCatalog?.()?.schedule || []).some((x) => x.code === code);
  function courseRow(m) {
    const c = m.c, cap = Number(c.capacity), enr = Number(c.enrolled);
    const seat = cap > 0 ? (enr >= cap ? "Full" : cap - enr + " open") : "";
    const added = inSchedule(c.code);
    return '<li class="sch-course' + (seat === "Full" ? " is-full" : "") + '">'
      + '<button type="button" class="sch-course-open" data-sch-course-open="' + esc(c.code) + '" title="Open ' + esc(c.code) + '">'
      + '<span class="sch-course-code">' + esc(c.code) + "</span>"
      + '<span class="sch-course-t">' + esc(niceTitle(c.title)) + "</span>"
      + (seat ? '<small class="sch-course-seat">' + seat + "</small>" : "") + "</button>"
      + '<button type="button" class="sch-ask-chip is-course" data-sch-ask-course="' + esc(c.code) + '" data-title="' + esc(niceTitle(c.title)) + '" aria-label="Ask about ' + esc(c.code) + '">Ask</button>'
      + '<button type="button" class="sch-course-add' + (added ? " is-added" : "") + '" data-sch-course-add="' + esc(c.code) + '"' + (added ? " disabled" : "")
      + ' aria-label="' + (added ? "In your schedule" : "Add " + esc(c.code) + " to your schedule") + '" title="' + (added ? "In your schedule" : "Add to schedule") + '">' + (added ? "✓" : "+") + "</button></li>";
  }
  function rungCourses(field, index) {
    const rows = coursesFor(field.id, field.name).filter((m) => m.level === index).slice(0, 3);
    if (!rows.length) return "";
    const { term } = catalogCourses();
    return block("calendar", "At Columbia" + (term ? " · " + esc(term.replace(/^(\d{4})-(\w+)$/, "$2 $1")) : ""), '<ul class="sch-courses">' + rows.map(courseRow).join("") + "</ul>");
  }

  function rung(level, index, field) {
    const [key, name, who] = LEVELS[index];
    const stack = level.s.split(",").map((s) => s.trim()).filter(Boolean);
    return `
      <article class="sch-rung is-l${index + 1}">
        <header><span class="sch-rung-badge">${key}</span><b>${name}</b><small>${who}</small></header>
        ${block("bulb", "Concepts", `<ul class="sch-concepts">${level.c.map((c) => `<li>${esc(c)}${field ? `<button type="button" class="sch-ask-chip" data-sch-ask-concept="${esc(c)}" data-field="${esc(field.name)}" data-level="${name}" aria-label="Ask about ${esc(c)}">Ask</button>` : ""}</li>`).join("")}</ul>`)}
        ${block("code", "Stack", `<div class="sch-stack-chips">${stack.map(toolChip).join("")}</div>`)}
        ${level.r.length ? block("book", "Read", `<ul class="sch-reads">${level.r.map(([t, meta, ref]) => `
          <li>${logo(refDomain(ref), t, "is-xs")}<div>${ext(refUrl(ref, t), `${esc(t)}${arrow}`)}<small>${esc(meta)}${ref.startsWith("arxiv:") ? ` · arXiv:${esc(ref.slice(6))}` : ref.startsWith("doi:") ? " · DOI" : !ref ? " · search" : ""}</small></div></li>`).join("")}</ul>`) : ""}
        ${level.k.length ? block("play", "Learn", `<ul class="sch-learn">${level.k.map(([t, url]) => `<li>${logo(url ? hostOf(url) : "", t, "is-xs")}<span>${url ? ext(url, `${esc(t)}${arrow}`) : esc(t)}</span></li>`).join("")}</ul>`) : ""}
        ${field ? rungCourses(field, index) : ""}
        ${level.o ? block("flag", "Open problems", `<ul class="sch-open">${level.o.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>`) : ""}
      </article>`;
  }

  /* Fields are grouped into broad areas, in this order. */
  const AREAS = ["Computing & AI", "Mathematics & natural sciences", "Engineering", "Social sciences", "Humanities", "Arts & design"];
  const AREA_OF = {
    llm: 0, generative: 0, rl: 0, robotics: 0, safety: 0, systems: 0, crypto: 0,
    foundations: 1, causal: 1, quantum: 1, bio: 1, neuro: 1,
  };
  const areaIndex = (field) => field.area != null ? AREAS.indexOf(field.area) : AREA_OF[field.id] ?? 0;
  const areaOf = (field) => AREAS[areaIndex(field)] || AREAS[0];
  const fieldSources = (field) => (field.arxiv || []).map((c) => ext(`https://arxiv.org/list/${c}/recent`, esc(c))).join("")
    + (field.src || []).map(([label, url]) => ext(url, esc(label))).join("");

  function papersDrawer(field) {
    const rows = field.levels.flatMap((level, i) => level.r.map(([t, meta, ref]) => `
      <li class="is-l${i + 1}">
        <span class="sch-paper-level">${LEVELS[i][0]}</span>
        ${logo(refDomain(ref), t, "is-xs")}
        ${ext(refUrl(ref, t), `<b>${esc(t)}</b>`)}
        <small>${esc(meta)}</small>
      </li>`));
    return rows.length ? `<div class="sch-papers is-tab"><ol>${rows.join("")}</ol></div>` : "";
  }

  const mapNodeOf = (field) => { if (!MAP) MAP = mapModel(); return MAP.nodes.find((x) => x.kind === "major" && x.field === field) || MAP.byId[field.id]; };
  function heroCrumbs(field) {
    const n = mapNodeOf(field);
    const chain = [];
    for (let p = n?.parent; p; p = p.parent) chain.unshift(p);
    return `<nav class="sch-drill-crumbs is-hero"><button type="button" data-sch-drill="">Map</button>${chain.map((p) => `<i aria-hidden="true"></i><button type="button" data-sch-drill="${p.id}">${esc(p.name)}</button>`).join("")}${n ? `<i aria-hidden="true"></i><button type="button" data-sch-drill="${n.id}">${esc(n.name)}</button>` : ""}</nav>`;
  }
  function heroSubs(field) {
    const n = mapNodeOf(field);
    const subs = (n && MAP_SUBS[n.id]) || [];
    if (!n) return "";
    return `<div class="sch-topic-chips is-hero"><span class="sch-chips-label">Sub-fields</span><button type="button" class="is-papers" data-sch-topic="${esc(n.name)}" data-m="${n.id}">All papers</button>${subs.map((x) => `<button type="button" data-sch-topic="${esc(x)}" data-m="${n.id}">${esc(x)}</button>`).join("")}</div>`;
  }
  function stackHero(field) {
    const tools = [];
    const seen = new Set();
    for (const level of field.levels) for (const name of level.s.split(",").map((x) => x.trim()).filter(Boolean)) {
      const domain = toolDomain(name);
      if (seen.has(name)) continue;
      seen.add(name);
      tools.push([name, domain]);
    }
    const papers = field.levels.reduce((n, l) => n + l.r.length, 0);
    const concepts = field.levels.reduce((n, l) => n + l.c.length, 0);
    const stat = (n, label) => `<div class="sch-hero-stat"><b>${n}</b><span>${label}</span></div>`;
    return `
        <div class="sch-hero">
          <div class="sch-hero-top">
            ${heroCrumbs(field)}
            <span class="sch-hero-code">${esc(field.code)}</span>
            <span class="sch-hero-arxiv">${fieldSources(field)}</span>
            ${followButton(field)}
          </div>
          <div class="sch-hero-main">
            <div><p class="sch-hero-area">${esc(areaOf(field))}</p><h3>${esc(field.name)}</h3>${field.short ? `<p class="sch-hero-short">${esc(field.short)}</p>` : ""}</div>
          </div>
          <div class="sch-hero-stats">${stat(4, "Levels")}${stat(concepts, "Concepts")}${stat(tools.length, "Tools")}${stat(papers, "Papers")}${coursesFor(field.id, field.name).length ? stat(coursesFor(field.id, field.name).length, "Courses this term") : ""}</div>
          ${heroSubs(field)}
        </div>`;
  }

  /* Research map: a radial network. Centre → 6 areas → disciplines → majors.
     Majors that have a full roadmap open it; the rest link to a paper search.
     Cross-links join majors that share methods or questions. */
  const MAP_AREAS = [
    ["Computing & AI", "#ee6f2d", [
      ["Machine learning", [["Language models", "llm"], ["Generative models", "generative"], ["Reinforcement learning", "rl"], ["ML systems", "systems"], ["AI safety", "safety"], ["Computer vision"], ["Speech & audio"]]],
      ["Computer science", [["Algorithms & theory"], ["Programming languages"], ["Databases"], ["Networks & distributed"], ["Security & privacy", "crypto"], ["Computer graphics"]]],
      ["Intelligent systems", [["Robotics", "robotics"], ["Recommender systems"], ["Autonomous vehicles"]]],
    ]],
    ["Sciences", "#3e63dd", [
      ["Mathematics", [["Math foundations", "foundations"], ["Pure mathematics"], ["Applied mathematics"], ["Statistics & causality", "causal"], ["Operations research"]]],
      ["Physical sciences", [["Quantum computing", "quantum"], ["Physics"], ["Astrophysics"], ["Chemistry"], ["Materials science"]]],
      ["Life sciences", [["AI for biology", "bio"], ["Neuroscience & BCI", "neuro"], ["Genomics"], ["Ecology & evolution"], ["Public health"]]],
      ["Earth & climate", [["Climate science"], ["Earth science"], ["Oceanography"]]],
    ]],
    ["Engineering", "#12a594", [
      ["Electrical", [["Electrical engineering"], ["Signal processing"], ["Semiconductors"]]],
      ["Physical systems", [["Mechanical engineering"], ["Civil engineering"], ["Aerospace"], ["Energy systems"]]],
      ["Bio & chemical", [["Biomedical engineering"], ["Chemical engineering"]]],
    ]],
    ["Social sciences", "#30a46c", [
      ["Economics & business", [["Economics", "econ"], ["Finance"], ["Management"], ["Marketing"]]],
      ["Mind & behaviour", [["Psychology", "psych"], ["Cognitive science"], ["Education"]]],
      ["Society & policy", [["Political science", "polisci"], ["Sociology & CSS", "sociology"], ["Anthropology"], ["Law"], ["Public policy"], ["Urban studies"], ["Intl. relations"]]],
    ]],
    ["Humanities", "#8e4ec6", [
      ["Past & culture", [["History & DH", "history"], ["Archaeology"], ["Classics"], ["Religious studies"]]],
      ["Thought & language", [["Philosophy", "philosophy"], ["Literature & linguistics", "literature"], ["Comparative lit."], ["Translation studies"], ["East Asian studies"]]],
    ]],
    ["Arts & design", "#d6409f", [
      ["Visual arts", [["Art history", "art"], ["Studio art"], ["Photography"], ["Film & media"]]],
      ["Design", [["Design & HCI", "design"], ["Architecture"], ["Graphic design"], ["Game design"]]],
      ["Performing arts", [["Music"], ["Theatre & dance"]]],
    ]],
  ];
  const slug = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const MAP_LINKS = `llm-generative llm-rl llm-safety llm-systems llm-literature-and-linguistics llm-philosophy llm-design llm-psych llm-polisci llm-speech-and-audio
    generative-computer-vision generative-art generative-design generative-bio rl-robotics rl-neuro rl-psych rl-econ rl-operations-research
    robotics-mechanical-engineering robotics-computer-vision robotics-autonomous-vehicles safety-philosophy safety-polisci safety-law
    systems-quantum systems-networks-and-distributed systems-semiconductors crypto-quantum crypto-law crypto-algorithms-and-theory
    foundations-llm foundations-algorithms-and-theory foundations-pure-mathematics causal-econ causal-polisci causal-sociology causal-psych causal-public-health
    bio-genomics bio-neuro bio-chemistry bio-biomedical-engineering neuro-cognitive-science neuro-philosophy quantum-physics physics-astrophysics
    chemistry-materials-science materials-science-semiconductors climate-science-econ climate-science-energy-systems earth-science-oceanography
    econ-finance econ-polisci econ-sociology econ-public-policy psych-cognitive-science psych-education psych-design polisci-intl-relations
    polisci-law sociology-anthropology sociology-urban-studies urban-studies-architecture history-archaeology history-classics history-literature-and-linguistics
    history-art philosophy-literature-and-linguistics philosophy-religious-studies literature-and-linguistics-translation-studies east-asian-studies-history
    art-photography art-studio-art photography-film-and-media film-and-media-game-design design-graphic-design design-game-design architecture-civil-engineering
    music-speech-and-audio music-theatre-and-dance recommender-systems-marketing computer-graphics-game-design signal-processing-speech-and-audio
    computer-vision-art computer-vision-astrophysics computer-vision-biomedical-engineering speech-and-audio-cognitive-science speech-and-audio-translation-studies
    llm-education llm-law llm-translation-studies llm-east-asian-studies llm-history generative-music generative-film-and-media generative-architecture generative-materials-science
    rl-finance rl-energy-systems systems-energy-systems safety-public-policy safety-intl-relations crypto-finance crypto-intl-relations
    algorithms-and-theory-econ algorithms-and-theory-physics programming-languages-philosophy databases-genomics databases-history networks-and-distributed-sociology
    computer-graphics-film-and-media computer-graphics-architecture robotics-aerospace robotics-biomedical-engineering robotics-theatre-and-dance
    recommender-systems-psych recommender-systems-music autonomous-vehicles-urban-studies autonomous-vehicles-law
    foundations-physics foundations-econ pure-mathematics-philosophy pure-mathematics-music applied-mathematics-climate-science applied-mathematics-finance applied-mathematics-aerospace
    causal-genomics operations-research-management operations-research-civil-engineering quantum-semiconductors quantum-chemistry physics-electrical-engineering physics-philosophy
    astrophysics-aerospace chemistry-chemical-engineering materials-science-mechanical-engineering bio-public-health neuro-music neuro-biomedical-engineering neuro-education
    genomics-anthropology genomics-law ecology-and-evolution-anthropology ecology-and-evolution-philosophy public-health-public-policy public-health-sociology
    climate-science-polisci climate-science-intl-relations climate-science-civil-engineering earth-science-archaeology oceanography-intl-relations
    energy-systems-public-policy energy-systems-polisci civil-engineering-urban-studies biomedical-engineering-public-health signal-processing-music
    econ-history econ-psych finance-law management-psych marketing-psych marketing-graphic-design anthropology-archaeology anthropology-religious-studies anthropology-music
    law-philosophy intl-relations-history intl-relations-east-asian-studies urban-studies-history history-film-and-media classics-architecture archaeology-art
    religious-studies-music philosophy-art literature-film-and-media literature-theatre-and-dance east-asian-studies-art translation-studies-film-and-media
    comparative-lit-east-asian-studies studio-art-design game-design-psych game-design-education design-cognitive-science architecture-energy-systems
    film-and-media-sociology photography-history music-physics theatre-and-dance-psych education-sociology law-public-policy finance-econ`;
  const MAP_SUBS = {"llm":["Pretraining & scaling","Instruction tuning & RLHF","Reasoning & chain of thought","Retrieval augmentation","Agents & tool use","Multimodal models","Evaluation & benchmarks","Interpretability"],"generative":["Diffusion models","Flow matching","GANs","Autoregressive image models","Video generation","3D & neural rendering","Audio synthesis"],"rl":["Policy gradients","Model-based RL","Offline RL","Multi-agent RL","Exploration","RL from human feedback","Bandits"],"systems":["Distributed training","Inference serving","Compilers & kernels","Quantization","Hardware accelerators","Data pipelines"],"safety":["Alignment","Mechanistic interpretability","Robustness & red-teaming","Scalable oversight","Evals & dangerous capabilities","AI governance"],"computer-vision":["Detection & segmentation","Video understanding","3D vision","Visual SLAM","Medical imaging","Vision-language models"],"speech-and-audio":["Speech recognition","Text to speech","Speaker identification","Music information retrieval","Audio event detection","Spoken dialogue"],"algorithms-and-theory":["Complexity theory","Graph algorithms","Approximation algorithms","Learning theory","Randomized algorithms","Algorithmic game theory"],"programming-languages":["Type systems","Program verification","Compilers","Program synthesis","Functional programming","Static analysis"],"databases":["Query optimization","Transactions","Data lakes & warehouses","Vector databases","Stream processing","Data integration"],"networks-and-distributed":["Consensus protocols","Cloud computing","Edge computing","Network measurement","Peer-to-peer systems","Software-defined networking"],"crypto":["Applied cryptography","Zero-knowledge proofs","Privacy & differential privacy","Systems security","Usable security","Blockchain"],"computer-graphics":["Rendering","Geometry processing","Animation & simulation","VR & AR","Computational photography","Visualization"],"robotics":["Manipulation","Locomotion","Motion planning","Robot learning","Human-robot interaction","Soft robotics"],"recommender-systems":["Collaborative filtering","Ranking & retrieval","Fairness in recommendation","Sequential recommendation","Online experiments"],"autonomous-vehicles":["Perception","Prediction","Planning & control","Simulation","Safety validation","Drones & UAVs"],"foundations":["Linear algebra","Probability","Optimization","Information theory","Real analysis","Numerical methods"],"pure-mathematics":["Algebra","Number theory","Topology","Geometry","Analysis","Combinatorics","Logic & set theory"],"applied-mathematics":["Differential equations","Dynamical systems","Mathematical biology","Fluid dynamics","Inverse problems","Scientific computing"],"causal":["Causal inference","Bayesian statistics","Experimental design","Time series","High-dimensional statistics","Survey methods"],"operations-research":["Linear & integer programming","Stochastic optimization","Supply chains","Queueing theory","Scheduling","Revenue management"],"quantum":["Quantum algorithms","Error correction","Quantum hardware","Quantum information","Quantum simulation","Quantum networking"],"physics":["Condensed matter","Particle physics","Quantum mechanics","Statistical physics","Optics & photonics","Plasma physics"],"astrophysics":["Cosmology","Exoplanets","Galaxies","Gravitational waves","Stellar physics","Radio astronomy"],"chemistry":["Organic chemistry","Physical chemistry","Computational chemistry","Inorganic chemistry","Analytical chemistry","Catalysis"],"materials-science":["Polymers","Nanomaterials","Batteries","2D materials","Metallurgy","Materials discovery"],"bio":["Protein structure","Drug discovery","Single-cell biology","Biological foundation models","Systems biology","Lab automation"],"neuro":["Systems neuroscience","Computational neuroscience","Brain-computer interfaces","Neuroimaging","Cognitive neuroscience","Neural coding"],"genomics":["Sequencing","Population genetics","Gene regulation","CRISPR & editing","Epigenetics","Microbiome"],"ecology-and-evolution":["Population ecology","Evolutionary biology","Conservation","Animal behaviour","Biodiversity","Phylogenetics"],"public-health":["Epidemiology","Global health","Health policy","Biostatistics","Environmental health","Health equity"],"climate-science":["Climate modelling","Atmospheric science","Climate impacts","Paleoclimate","Carbon cycle","Extreme weather"],"earth-science":["Geology","Seismology","Hydrology","Remote sensing","Volcanology","Geochemistry"],"oceanography":["Physical oceanography","Marine biology","Ocean chemistry","Coastal systems","Polar oceans"],"electrical-engineering":["Circuits","Power electronics","Control systems","Embedded systems","RF & wireless","Photonics"],"signal-processing":["Communications","Image processing","Compressed sensing","Radar & sonar","Audio DSP","Sensor fusion"],"semiconductors":["Device physics","Chip design","Fabrication","EDA tools","Memory technology","Advanced packaging"],"mechanical-engineering":["Fluid mechanics","Thermodynamics","Solid mechanics","Manufacturing","Mechatronics","Additive manufacturing"],"civil-engineering":["Structural engineering","Transportation","Geotechnical engineering","Water resources","Construction","Smart infrastructure"],"aerospace":["Aerodynamics","Propulsion","Spacecraft design","Guidance & navigation","Orbital mechanics","Space systems"],"energy-systems":["Solar & wind","Power grids","Energy storage","Nuclear energy","Hydrogen","Energy economics"],"biomedical-engineering":["Medical devices","Biomaterials","Tissue engineering","Medical imaging","Neural engineering","Wearables"],"chemical-engineering":["Reaction engineering","Process design","Transport phenomena","Separations","Bioprocessing","Green chemistry"],"econ":["Microeconomics","Macroeconomics","Econometrics","Development economics","Labour economics","Behavioural economics","Industrial organisation"],"finance":["Asset pricing","Corporate finance","Market microstructure","Fintech","Risk management","Banking"],"management":["Strategy","Organisational behaviour","Entrepreneurship","Innovation","Operations management","Leadership"],"marketing":["Consumer behaviour","Marketing analytics","Branding","Pricing","Digital advertising"],"psych":["Social psychology","Developmental psychology","Clinical psychology","Personality","Perception","Judgement & decision making"],"cognitive-science":["Language & cognition","Memory","Attention","Concepts & categories","Computational cognition","Embodied cognition"],"education":["Learning sciences","Educational technology","Assessment","Curriculum","Higher education","Education policy"],"polisci":["Comparative politics","American politics","Political theory","Elections & voting","Political economy","Political behaviour"],"sociology":["Social networks","Inequality","Computational social science","Demography","Organisations","Culture"],"anthropology":["Cultural anthropology","Biological anthropology","Medical anthropology","Linguistic anthropology","Ethnography","Digital anthropology"],"law":["Constitutional law","Law & technology","International law","Law & economics","Criminal justice","Intellectual property"],"public-policy":["Policy evaluation","Health policy","Tech policy","Environmental policy","Social policy","Public finance"],"urban-studies":["Urban planning","Housing","Mobility","Smart cities","Urban economics","Urban geography"],"intl-relations":["Security studies","International political economy","Diplomacy","Conflict & peace","Global governance","Foreign policy"],"history":["Economic history","Global history","History of science","Social history","Digital history","Intellectual history"],"archaeology":["Prehistory","Classical archaeology","Bioarchaeology","Digital archaeology","Heritage","Landscape archaeology"],"classics":["Greek","Latin","Ancient philosophy","Ancient history","Papyrology","Reception studies"],"religious-studies":["Buddhism","Christianity","Islam","Religion & society","Sacred texts","Comparative religion"],"philosophy":["Ethics","Philosophy of mind","Epistemology","Logic","Philosophy of science","Political philosophy","Metaphysics"],"literature":["Syntax","Semantics","Phonology","Sociolinguistics","Literary theory","Computational linguistics","Poetics"],"comparative-lit":["World literature","Postcolonial studies","Literary translation","Genre & form","Narrative theory"],"translation-studies":["Literary translation","Machine translation","Interpreting","Localisation","Translation history"],"east-asian-studies":["Chinese studies","Japanese studies","Korean studies","Southeast Asia","Modern East Asian history"],"art":["Renaissance art","Modern & contemporary art","Asian art","Museum studies","Iconography","Technical art history"],"studio-art":["Painting","Sculpture","Printmaking","Installation","New media art","Drawing"],"photography":["Documentary","Fine-art photography","Photojournalism","History of photography","Computational photography"],"film-and-media":["Film theory","Documentary","Media studies","Animation","Television","Digital media"],"design":["Interaction design","User research","Accessibility","Information visualisation","Service design","Design systems"],"architecture":["Architectural history","Sustainable design","Computational design","Urban design","Building technology","Landscape architecture"],"graphic-design":["Typography","Branding & identity","Editorial design","Motion graphics","Data visualisation"],"game-design":["Game mechanics","Narrative design","Level design","Serious games","Game studies","Procedural generation"],"music":["Composition","Musicology","Music theory","Ethnomusicology","Music technology","Performance"],"theatre-and-dance":["Choreography","Performance studies","Dramaturgy","Directing","Dance studies","Theatre history"]};
  function mapModel() {
    const fields = STACKS();
    const nodes = [];
    const cx = 500, cy = 470;
    let slots = 0;
    MAP_AREAS.forEach(([, , groups], ai) => { groups.forEach((g, gi) => { slots += g[1].length + (gi ? 0.6 : 0); }); slots += 1.6; });
    const step = (Math.PI * 2) / slots;
    let s = 0.8;
    const at = (r, a) => [cx + r * Math.cos(a - Math.PI / 2), cy + r * Math.sin(a - Math.PI / 2)];
    const areas = MAP_AREAS.map(([name, color, groups]) => {
      const area = { id: `a-${slug(name)}`, kind: "area", name, color, children: [] };
      groups.forEach(([gname, majors], gi) => {
        if (gi) s += 0.6;
        const group = { id: `g-${slug(gname)}`, kind: "group", name: gname, color, parent: area, children: [] };
        majors.forEach(([mname, stack]) => {
          const field = fields.find((f) => f.id === (stack || slug(mname)));
          const m = { id: stack || slug(mname), kind: "major", name: mname, color, parent: group, field, angle: s * step };
          group.children.push(m);
          s += 1;
        });
        group.angle = (group.children[0].angle + group.children.at(-1).angle) / 2;
        area.children.push(group);
      });
      s += 1.6;
      area.angle = (area.children[0].angle + area.children.at(-1).angle) / 2;
      return area;
    });
    for (const a of areas) {
      [a.x, a.y] = at(150, a.angle); nodes.push(a);
      for (const g of a.children) {
        [g.x, g.y] = at(262, g.angle); nodes.push(g);
        for (const m of g.children) { [m.x, m.y] = at(360, m.angle); nodes.push(m); }
      }
    }
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    const links = [];
    const seenLinks = new Set();
    const words = MAP_LINKS.trim().split(/\s+/);
    for (const w of words) {
      // ids may themselves contain "-": find a split where both halves are majors.
      const parts = w.split("-");
      for (let i = 1; i < parts.length; i++) {
        const a = parts.slice(0, i).join("-"), b = parts.slice(i).join("-");
        if (byId[a]?.kind === "major" && byId[b]?.kind === "major") {
          const key = [a, b].sort().join("|");
          if (!seenLinks.has(key)) { seenLinks.add(key); links.push([byId[a], byId[b]]); }
          break;
        }
      }
    }
    return { nodes, areas, byId, links, cx, cy, at };
  }
  let MAP;
  const mapNeighbours = (n) => {
    const set = new Set([n.id]);
    for (let p = n.parent; p; p = p.parent) set.add(p.id);
    const down = (x) => (x.children || []).forEach((c) => { set.add(c.id); down(c); });
    down(n);
    for (const [a, b] of MAP.links) {
      if (a === n || set.has(a.id) && n.kind !== "major") { set.add(b.id); }
      if (b === n || set.has(b.id) && n.kind !== "major") { set.add(a.id); }
    }
    return set;
  };
  function netInfo(n) {
    if (!n) return "";
    const roadmaps = (x) => x.kind === "major" ? (x.field ? 1 : 0) : x.children.reduce((k, c) => k + roadmaps(c), 0);
    const majors = (x) => x.kind === "major" ? 1 : x.children.reduce((k, c) => k + majors(c), 0);
    const crumbs = [];
    for (let p = n.parent; p; p = p.parent) crumbs.unshift(p.name);
    const links = n.kind === "major" ? MAP.links.filter(([a, b]) => a === n || b === n).length : 0;
    const stats = n.kind === "major"
      ? (n.field ? `<span><b>${n.field.levels.reduce((k, l) => k + l.c.length, 0)}</b>concepts</span><span><b>${paperCount(n.field)}</b>papers</span>` : "") + `<span><b>${links}</b>links</span>`
      : `<span><b>${majors(n)}</b>majors</span><span><b>${roadmaps(n)}</b>roadmaps</span>`;
    const action = n.kind !== "major" ? ""
      : n.field ? `<button type="button" class="sch-net-open" data-sch-stack="${esc(n.field.id)}">Roadmap<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5"/></svg></button>`
        : `<a class="sch-net-open is-ghost" href="https://scholar.google.com/scholar?q=${encodeURIComponent(n.name)}" target="_blank" rel="noopener noreferrer">Search papers<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2h6v6M10 2 3 9"/></svg></a>`;
    return `
      <div class="sch-net-card" style="--c:${n.color}">
        ${crumbs.length ? `<small>${crumbs.map(esc).join(" / ")}</small>` : ""}
        <b>${esc(n.name)}</b>
        <div class="sch-net-info-stats">${stats}</div>
        ${action}
      </div>`;
  }
  /* The map is a globe: the six areas sit at the faces of an octahedron, disciplines ring each area,
     majors fan out from their discipline. Drag to turn it; it drifts slowly on its own. */
  const GLOBE_DIRS = { "Computing & AI": [0, 0, 1], "Sciences": [1, 0, 0], "Engineering": [0, -1, 0], "Social sciences": [-1, 0, 0], "Humanities": [0, 0, -1], "Arts & design": [0, 1, 0] };
  const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
  const basis = (d) => { const up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; const u = v3.norm(v3.cross(up, d)); return [u, v3.cross(d, u)]; };
  const around = (d, u, v, alpha, phi) => v3.norm(v3.add(v3.mul(d, Math.cos(alpha)), v3.mul(v3.add(v3.mul(u, Math.cos(phi)), v3.mul(v, Math.sin(phi))), Math.sin(alpha))));
  function globePlace() {
    const deg = Math.PI / 180;
    for (const a of MAP.areas) {
      a.p = GLOBE_DIRS[a.name] || [0, 0, 1];
      const [u, v] = basis(a.p);
      const K = a.children.length;
      a.children.forEach((g, k) => {
        g.p = around(a.p, u, v, 25 * deg, (2 * Math.PI * k) / K + Math.PI / 2);
        // Majors fan outward from the discipline, away from the area centre.
        const out = v3.norm(v3.add(g.p, v3.mul(a.p, -v3.dot(g.p, a.p))));
        const side = v3.cross(g.p, out);
        const M = g.children.length, spread = Math.min(220, 40 * (M - 1)) * deg, r = (M > 5 ? 15 : 13) * deg;
        g.children.forEach((m, j) => { m.p = around(g.p, out, side, r, M === 1 ? 0 : -spread / 2 + (spread * j) / (M - 1)); });
      });
    }
  }
  function renderNet() {
    MAP = mapModel();
    globePlace();
    const { nodes, areas, links } = MAP;
    const tree = areas.map((a) => `<path class="sch-gpath is-tree" data-area="${a.id}" data-side="f" stroke="${a.color}"/><path class="sch-gpath is-tree is-back" data-area="${a.id}" data-side="b" stroke="${a.color}"/>`);
    const cross = areas.map((a) => `<path class="sch-gpath is-xlink" data-xarea="${a.id}" stroke="${a.color}"/>`).join("") + `<path class="sch-gpath is-hi" data-hi/>`;
    const grat = Array.from({ length: 11 }, (_, i) => `<path class="sch-grat" data-grat="${i}"/>`).join("");
    const nodeMarkup = nodes.map((n) => {
      if (n.kind === "area") {
        const w = n.name.length * 9.2 + 30;
        return `<g class="sch-node is-area" data-node="${n.id}" data-sch-drill="${n.id}" style="--c:${n.color}" tabindex="0" role="button" aria-label="${esc(n.name)}">
          <circle class="sch-node-dot" r="1"/><rect class="sch-area-pill" x="${(-w / 2).toFixed(1)}" y="-16" width="${w.toFixed(1)}" height="32" rx="16"/><text class="sch-label is-area" text-anchor="middle" dominant-baseline="middle">${esc(n.name)}</text></g>`;
      }
      if (n.kind === "group") return `<g class="sch-node is-group" data-node="${n.id}" data-sch-drill="${n.id}" style="--c:${n.color}" tabindex="0" role="button" aria-label="${esc(n.name)}"><circle class="sch-node-dot" r="5.5"/><text class="sch-label is-group" text-anchor="middle" y="-12" font-size="13">${esc(n.name)}</text></g>`;
      return `<g class="sch-node is-major${n.field ? " has-roadmap" : ""}" data-node="${n.id}" data-sch-drill="${n.id}" style="--c:${n.color}" tabindex="0" role="button" aria-label="${esc(n.name)}"><circle class="sch-node-dot" r="4.5"/><text class="sch-label is-major" dominant-baseline="middle" font-size="13">${esc(n.name)}</text></g>`;
    }).join("");
    const majors = nodes.filter((n) => n.kind === "major");
    return `
      <section class="sch-net is-globe" data-sch-net>
        ${introMarkup()}
        <div class="sch-net-info" data-sch-net-info></div>
        <div class="sch-net-stage"><svg class="sch-net-svg" viewBox="40 10 920 920" role="img" aria-label="Research globe: ${majors.length} majors in ${areas.length} areas">
          <defs>
            <radialGradient id="sch-globe-fill" cx="50%" cy="50%" r="50%"><stop offset=".62" stop-color="#8a7a5c" stop-opacity="0"/><stop offset=".9" stop-color="#8a7a5c" stop-opacity=".035"/><stop offset="1" stop-color="#8a7a5c" stop-opacity=".075"/></radialGradient>
            <radialGradient id="sch-globe-spec" cx="36%" cy="24%" r="38%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
            <linearGradient id="sch-globe-rimg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#a89c84" stop-opacity=".16"/><stop offset="1" stop-color="#7d705a" stop-opacity=".22"/></linearGradient>
            <radialGradient id="sch-globe-floor" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#5a4a30" stop-opacity=".13"/><stop offset="1" stop-color="#5a4a30" stop-opacity="0"/></radialGradient>
          </defs>
          <ellipse class="sch-globe-floor" cx="500" cy="892" rx="300" ry="20" fill="url(#sch-globe-floor)"/>
          <circle class="sch-globe" cx="500" cy="470" r="400" fill="url(#sch-globe-fill)"/>
          <circle class="sch-globe-spec" cx="500" cy="470" r="400" fill="url(#sch-globe-spec)"/>
          <circle class="sch-globe-rim" cx="500" cy="470" r="400" stroke="url(#sch-globe-rimg)"/>
          <g class="sch-grats">${grat}</g>
          <g class="sch-net-edges">${tree.join("")}${cross}</g>
          <g class="sch-net-nodes">${nodeMarkup}</g>
        </svg></div>
        <p class="sch-drill-hint">Drag to turn · hover to see connections · click to open</p>
      </section>`;
  }
  let globeRot = { yaw: -0.5, pitch: 0.42 };
  function startGlobe(net) {
    if (!net || net.dataset.live) return;
    net.dataset.live = "1";
    const svg = net.querySelector("svg"), CX = 500, CY = 470, R = 400;
    const byId = MAP.byId;
    const els = [...net.querySelectorAll(".sch-node")].map((el) => ({ el, n: byId[el.dataset.node], dot: el.querySelector(".sch-node-dot"), text: el.querySelector("text"), pill: el.querySelector("rect") }));
    const treeEdges = [];
    for (const ar of MAP.areas) for (const g of ar.children) { treeEdges.push([ar, g, ar.id]); for (const m of g.children) treeEdges.push([g, m, ar.id]); }
    const treePaths = Object.fromEntries(MAP.areas.map((ar) => [ar.id, { f: net.querySelector(`.is-tree[data-area="${ar.id}"][data-side="f"]`), b: net.querySelector(`.is-tree[data-area="${ar.id}"][data-side="b"]`) }]));
    const xPaths = Object.fromEntries(MAP.areas.map((ar) => [ar.id, net.querySelector(`[data-xarea="${ar.id}"]`)])), hiPath = net.querySelector("[data-hi]");
    const areaOfNode = (n) => { while (n.parent) n = n.parent; return n.id; };
    const grats = [...net.querySelectorAll(".sch-grat")];
    const gratPts = [];
    for (let i = 0; i < 6; i++) { const lon = (i * Math.PI) / 6; gratPts.push(Array.from({ length: 73 }, (_, k) => { const t = (k / 72) * Math.PI * 2; return [Math.cos(t) * Math.sin(lon), Math.sin(t), Math.cos(t) * Math.cos(lon)]; })); }
    for (const lat of [-60, -30, 0, 30, 60]) { const r = Math.cos(lat * Math.PI / 180), y = Math.sin(lat * Math.PI / 180); gratPts.push(Array.from({ length: 73 }, (_, k) => { const t = (k / 72) * Math.PI * 2; return [r * Math.cos(t), y, r * Math.sin(t)]; })); }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let vel = reduce ? 0 : 0.0012, drag = null, moved = false, hovering = false, frame = 0, dirty = true, goto = null;
    const anim = { fade: 0, prog: 1, fid: null, near: null, live: false };
    // The orb's tantrum: everything on the globe drops to the floor and piles up in a tangle (lines
    // follow their points, so they stretch into knots). Soothing the orb floats it all back.
    // mode 0 = off, 1 = falling/fallen, 2 = rising back.
    const prank = { mode: 0, t0: 0, now: 0 };
    const seedOf = (p) => { const v = Math.sin(p[0] * 127.1 + p[1] * 311.7 + p[2] * 74.7) * 43758.5453; return v - Math.floor(v); };
    const bounce = (u) => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75; if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375; return n * (u -= 2.625 / d) * u + 0.984375; };
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const prankG = (sd) => {
      if (!prank.mode) return 0;
      if (reduce) return prank.mode === 1 ? 1 : 0;
      const t = (prank.now - prank.t0) / 1000;
      if (prank.mode === 1) return bounce(clamp01((t - sd * 0.8) / 0.9));
      const u = clamp01((t - (1 - sd) * 0.45) / 0.8);
      return 1 - (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
    };
    const FLOOR = CY + R * 1.02;
    const fallTo = (x, y, sd) => {
      const g = prankG(sd);
      if (!g) return [x, y, 0];
      const a = (sd * 7.13) % 1, b = (sd * 13.7) % 1;
      const tx = CX + (x - CX) * 1.08 + (a - 0.5) * 70;
      const heap = 190 * Math.max(0, 1 - ((tx - CX) / (R * 1.15)) ** 2);
      const ty = FLOOR - heap * b * b - 4;
      return [x + (tx - x) * g, y + (ty - y) * g, g];
    };
    net._prank = (on) => {
      if (on ? prank.mode === 1 : !prank.mode) return;
      prank.mode = on ? 1 : 2; prank.t0 = performance.now();
      if (on) { goto = null; netPinned = null; netFocus(net, null); }
      net.classList.toggle("is-orb-prank", on);
      dirty = true;
      if (reduce) { if (!on) prank.mode = 0; draw(); }
    };
    // Turn the globe so a field faces the viewer.
    net._goto = (id) => {
      const n = MAP.byId[id]; if (!n) return;
      const p = n.p, h = Math.hypot(p[0], p[2]);
      let d = Math.atan2(-p[0], p[2]) - globeRot.yaw;
      d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      goto = { yaw: globeRot.yaw + d, pitch: Math.max(-1.3, Math.min(1.3, Math.atan2(p[1], h) * 0.85)), id };
      vel = 0; dirty = true;
    };
    const rot = (p) => {
      const cy = Math.cos(globeRot.yaw), sy = Math.sin(globeRot.yaw), cp = Math.cos(globeRot.pitch), sp = Math.sin(globeRot.pitch);
      const x = p[0] * cy + p[2] * sy, z0 = -p[0] * sy + p[2] * cy;
      return [x, p[1] * cp - z0 * sp, p[1] * sp + z0 * cp];
    };
    const slerp = (a, b, t) => { const d = Math.max(-1, Math.min(1, v3.dot(a, b))), w = Math.acos(d); if (w < 1e-4) return a; const s = Math.sin(w); return v3.add(v3.mul(a, Math.sin((1 - t) * w) / s), v3.mul(b, Math.sin(t * w) / s)); };
    // Arcs are sampled once in 3D; each frame only rotates and projects the samples.
    const sample = (a, b, lift, n) => Array.from({ length: n + 1 }, (_, k) => v3.mul(slerp(a.p, b.p, k / n), 1 + lift * Math.sin((Math.PI * k) / n)));
    treeEdges.forEach((e) => { e.pts = sample(e[0], e[1], 0.02, 10); });
    const linkEdges = MAP.links.map(([x, y]) => ({ a: x, b: y, pts: sample(x, y, 0.16, 16), area: areaOfNode(x) }));
    // Canvas layer behind the SVG: a dot-matrix "earth" where each area is a continent, plus links on the far side.
    const stage = svg.parentNode, cv = document.createElement("canvas");
    cv.className = "sch-globe-canvas"; cv.setAttribute("aria-hidden", "true"); stage.insertBefore(cv, svg);
    const ctx = cv.getContext("2d");
    const fit = () => {
      const b = svg.getBoundingClientRect(), sb = stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!b.width || !b.height) return;
      Object.assign(cv.style, { left: b.left - sb.left + "px", top: b.top - sb.top + "px", width: b.width + "px", height: b.height + "px" });
      cv.width = Math.round(b.width * dpr); cv.height = Math.round(b.height * dpr);
      const k = Math.min(b.width / 920, b.height / 920);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ((b.width - 920 * k) / 2 - 40 * k), dpr * ((b.height - 920 * k) / 2 - 10 * k));
      dirty = true;
    };
    const ro = new ResizeObserver(fit); ro.observe(svg);
    const anchors = MAP.nodes.map((n) => ({ p: n.p, c: n.color, r: n.kind === "area" ? 0.4 : n.kind === "group" ? 0.3 : 0.21 }));
    const buckets = new Map();
    const N = 1700, golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), th = golden * i, p = [Math.cos(th) * r, y, Math.sin(th) * r];
      const wob = Math.sin(p[0] * 11.3 + p[1] * 6.1) * Math.sin(p[2] * 8.7 + p[0] * 4.3) * 0.08 + Math.sin(p[1] * 23 + p[2] * 17) * 0.025;
      let best = null, bd = 9;
      for (const a of anchors) { const ang = Math.acos(Math.max(-1, Math.min(1, v3.dot(p, a.p)))); if (ang < a.r + wob && ang < bd) { bd = ang; best = a; } }
      const key = best ? best.c : "";
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(p);
    }
    const BINS = 4;
    const strokeGroups = (groups, alpha, width, colorOf = (k) => k) => {
      ctx.lineWidth = width; ctx.globalAlpha = alpha;
      for (const k in groups) {
        ctx.beginPath();
        for (const P of groups[k]) for (let i = 0; i < P.length; i++) i ? ctx.lineTo(P[i][0], P[i][1]) : ctx.moveTo(P[i][0], P[i][1]);
        ctx.strokeStyle = colorOf(k); ctx.stroke();
      }
    };
    const areaColor = Object.fromEntries(MAP.areas.map((a) => [a.id, a.color]));
    const lerp = (a, b, t) => a + (b - a) * t;
    const partial = (P, t) => {
      if (t >= 1) return P;
      const k = t * (P.length - 1), i = Math.floor(k), fr = k - i, out = P.slice(0, i + 1);
      if (i + 1 < P.length) out.push([lerp(P[i][0], P[i + 1][0], fr), lerp(P[i][1], P[i + 1][1], fr), lerp(P[i][2], P[i + 1][2], fr)]);
      return out;
    };
    function paintCanvas({ tf, xs, back, hi, hiColor, f, prog }) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore();
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      // Links on the far side of the globe, faint, so the whole network reads through the glass.
      strokeGroups(back, lerp(0.13, 0.04, f), 1);
      // Dots: front hemisphere only, brighter toward the viewer.
      for (const [c, pts] of buckets) {
        const land = Boolean(c);
        ctx.fillStyle = land ? c : "#8b8170";
        const bins = Array.from({ length: BINS }, () => []);
        for (const p of pts) { const q = rot(p); if (q[2] < 0.03) continue; if (prank.mode) q.push(p.sd ??= seedOf(p)); bins[Math.min(BINS - 1, Math.floor(q[2] * BINS))].push(q); }
        bins.forEach((qs, bi) => {
          if (!qs.length) return;
          const z = (bi + 0.5) / BINS, rad = (land ? 2.6 : 1.7) * (0.65 + 0.35 * z);
          ctx.globalAlpha = (land ? 0.16 + 0.5 * z : 0.07 + 0.13 * z) * lerp(1, 0.55, f);
          ctx.beginPath();
          for (const q of qs) { let x = CX + R * q[0], y = CY - R * q[1]; if (prank.mode) [x, y] = fallTo(x, y, q[3]); ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, 6.2832); }
          ctx.fill();
        });
      }
      strokeGroups(tf, lerp(0.4, 0.12, f), 1.2, (k) => areaColor[k]);
      strokeGroups(xs, lerp(0.28, 0.06, f), 1, (k) => areaColor[k]);
      if (hi.length && f > 0.01) {
        // Grow each line, then keep only what is on the visible side of the globe.
        const parts = [];
        for (const P of hi) { let run = []; for (const p of partial(P, prog)) { if ((p[2] ?? 1) > -0.04 && (p[0] - CX) ** 2 + (p[1] - CY) ** 2 <= (R * 1.04) ** 2) run.push(p); else { if (run.length > 1) parts.push(run); run = []; } } if (run.length > 1) parts.push(run); }
        strokeGroups({ [hiColor]: parts }, 0.85 * f, 1.7);
        // A soft glow head travels along each line while it grows.
        if (prog < 1) { ctx.fillStyle = hiColor; ctx.globalAlpha = 0.5 * f; ctx.beginPath(); for (const P of parts) { const [x, y] = P[P.length - 1]; ctx.moveTo(x + 3, y); ctx.arc(x, y, 3, 0, 6.2832); } ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    }
    const seg = (pts) => { let d = "", z = 0, zmin = 1; for (let k = 0; k < pts.length; k++) { const q = rot(pts[k]); z += q[2]; if (q[2] < zmin) zmin = q[2]; d += (k ? "L" : "M") + (CX + R * q[0]).toFixed(0) + " " + (CY - R * q[1]).toFixed(0); } return [d, z / pts.length, zmin]; };
    function draw() {
      for (const e of els) {
        const q = rot(e.n.p), sd = prank.mode ? seedOf(e.n.p) : 0, [x, y, g] = prank.mode ? fallTo(CX + R * q[0], CY - R * q[1], sd) : [CX + R * q[0], CY - R * q[1], 0];
        e.z = q[2];
        e.el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})${g ? ` rotate(${((sd - 0.5) * 80 * g).toFixed(1)})` : ""} scale(${(0.75 + 0.25 * q[2]).toFixed(2)})`);
        const dep = Math.round((0.12 + 0.88 * Math.max(0, (q[2] + 0.35) / 1.35)) * 20) / 20;
        if (dep !== e.dep) { e.dep = dep; e.el.style.setProperty("--dep", dep); }
        const back = q[2] < -0.05;
        if (back !== e.back) { e.back = back; e.el.classList.toggle("is-back", back); }
        const far = q[2] < 0.42;
        if (far !== e.far) { e.far = far; e.el.classList.toggle("is-far", far); }
        if (e.n.kind === "major" && e.text) { const right = x >= CX; if (right !== e.right) { e.right = right; e.text.setAttribute("x", right ? 9 : -9); e.text.setAttribute("text-anchor", right ? "start" : "end"); } }
      }
      // Focus animates: lines grow out from the focused field and the rest fades, so hovering never flashes.
      const liveNear = net._near, liveFid = net._focusId;
      if (liveFid && liveFid !== anim.fid) { anim.fid = liveFid; anim.near = liveNear; anim.prog = 0; }
      anim.fade += ((liveNear ? 1 : 0) - anim.fade) * 0.16;
      if (liveFid) anim.prog = Math.min(1, anim.prog + 0.04);
      anim.live = Math.abs((liveNear ? 1 : 0) - anim.fade) > 0.008 || Boolean(liveFid && anim.prog < 1);
      prank.now = performance.now();
      if (prank.mode === 2 && (reduce || prank.now - prank.t0 > 1400)) { prank.mode = 0; }
      const near = anim.fade > 0.01 && !prank.mode ? anim.near : null, fid = anim.fid, fkind = near && MAP.byId[fid]?.kind;
      const proj = prank.mode
        ? (pts) => pts.map((p) => { const q = rot(p), [x, y] = fallTo(CX + R * q[0], CY - R * q[1], seedOf(p)); return [x, y, q[2]]; })
        : (pts) => pts.map((p) => { const q = rot(p); return [CX + R * q[0], CY - R * q[1], q[2]]; });
      const tf = {}, xs = {}, back = {}, hi = [];
      for (const e of treeEdges) {
        const P = proj(e.pts); let z = 0; for (const p of P) z += p[2];
        if (near && near.has(e[0].id) && near.has(e[1].id)) hi.push(e[1].id === fid ? P.slice().reverse() : P);
        if (z / P.length >= -0.1) (tf[e[2]] ||= []).push(P);
      }
      for (const e of linkEdges) {
        const P = proj(e.pts); let zmin = 1; for (const p of P) if (p[2] < zmin) zmin = p[2];
        if (near && near.has(e.a.id) && near.has(e.b.id) && (e.a.id === fid || e.b.id === fid || fkind !== "major")) { hi.push(e.b.id === fid ? P.slice().reverse() : P); (xs[e.area] ||= []).push(P); }
        else if (zmin > -0.02) (xs[e.area] ||= []).push(P);
        else (back[e.a.color] ||= []).push(P);
      }
      paintCanvas({ tf, xs, back, hi, hiColor: fid ? MAP.byId[fid].color : "#000", f: near ? anim.fade : 0, prog: 1 - Math.pow(1 - anim.prog, 3) });
      if (frame++ % 24 === 0) { const parent = els[0]?.el.parentNode; const order = [...els].sort((a, b) => a.z - b.z); if (order.some((e, i) => parent.children[i] !== e.el)) order.forEach((e) => parent.appendChild(e.el)); }
    }
    function tick() {
      if (!net.isConnected) { ro.disconnect(); return; }
      if (goto && !drag) {
        const dy = goto.yaw - globeRot.yaw, dp = goto.pitch - globeRot.pitch;
        globeRot.yaw += dy * 0.09; globeRot.pitch += dp * 0.09; dirty = true;
        if (Math.abs(dy) < 0.002 && Math.abs(dp) < 0.002) { const id = goto.id; goto = null; draw(); if (netPinned === id) netFocus(net, id); }
      } else if (prank.mode) {
        if (prank.mode === 2 || performance.now() - prank.t0 < 2200) dirty = true;
      } else if (!drag && !hovering && !netPinned) { globeRot.yaw += vel; if (!reduce) vel += (0.0012 - vel) * 0.02; dirty = true; }
      if (anim.live) dirty = true;
      if (dirty || drag) { draw(); dirty = false; }
      if (!reduce || drag) requestAnimationFrame(tick);
    }
    svg.addEventListener("pointerdown", (ev) => { if (prank.mode) return; goto = null; if (netPinned) { netPinned = null; netFocus(net, null); } drag = { x: ev.clientX, y: ev.clientY, yaw: globeRot.yaw, pitch: globeRot.pitch, t: performance.now() }; moved = false; });
    window.addEventListener("pointermove", (ev) => {
      if (!drag || !net.isConnected) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (Math.hypot(dx, dy) > 4) { moved = true; net.classList.add("is-dragging"); }
      if (!moved) return;
      const scale = 1 / (svg.getBoundingClientRect().height * 0.42);
      const yaw = drag.yaw + dx * scale; vel = (yaw - globeRot.yaw) * 0.6; globeRot.yaw = yaw;
      globeRot.pitch = Math.max(-1.3, Math.min(1.3, drag.pitch + dy * scale));
      dirty = true;
      if (reduce) draw();
    });
    window.addEventListener("pointerup", () => { drag = null; net.classList.remove("is-dragging"); });
    svg.addEventListener("click", (ev) => { if (moved) { ev.stopPropagation(); ev.preventDefault(); moved = false; } }, true);
    net.addEventListener("pointerover", (ev) => { if (ev.target.closest?.(".sch-node")) { hovering = true; dirty = true; } });
    net.addEventListener("pointerout", (ev) => { if (ev.target.closest?.(".sch-node") && !ev.relatedTarget?.closest?.(".sch-node")) { hovering = false; dirty = true; } });
    // Every point on the globe opens something: hover shows the nearest field, click opens it.
    const pickable = MAP.nodes;
    const surfaceNode = (ev) => {
      const m = svg.getScreenCTM(); if (!m) return null;
      const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
      const x = (pt.x - CX) / R, y = -(pt.y - CY) / R, rr = x * x + y * y;
      if (rr > 1) return null;
      const z = Math.sqrt(1 - rr);
      const cy = Math.cos(globeRot.yaw), sy = Math.sin(globeRot.yaw), cp = Math.cos(globeRot.pitch), sp = Math.sin(globeRot.pitch);
      const p1 = y * cp + z * sp, z0 = -y * sp + z * cp, p = [x * cy - z0 * sy, p1, x * sy + z0 * cy];
      let best = null, bd = -2;
      for (const n of pickable) { const d = v3.dot(p, n.p) + (n.kind === "major" ? 0.004 : 0); if (d > bd) { bd = d; best = n; } }
      return bd > Math.cos(0.5) ? best : null;
    };
    let surf = null;
    svg.addEventListener("pointermove", (ev) => {
      if (prank.mode || (drag && moved)) return;
      if (ev.target.closest?.(".sch-node")) { surf = null; return; }
      const n = surfaceNode(ev);
      if ((n?.id || null) === surf) return;
      surf = n?.id || null;
      net.classList.toggle("is-surface", Boolean(n));
      hovering = Boolean(n); dirty = true;
      netFocus(net, surf);
    });
    svg.addEventListener("pointerleave", () => { if (!surf) return; surf = null; hovering = false; net.classList.remove("is-surface"); netFocus(net, null); });
    svg.addEventListener("click", (ev) => {
      if (moved || ev.target.closest?.(".sch-node")) return;
      const n = surfaceNode(ev);
      const el = n && net.querySelector(`.sch-node[data-node="${CSS.escape(n.id)}"]`);
      if (el) el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    net._redraw = () => { dirty = true; if (reduce) draw(); };
    fit();
    draw();
    requestAnimationFrame(tick);
  }
  let netDrill = null;
  const scholarUrl = (q) => `https://scholar.google.com/scholar?q=${encodeURIComponent(q)}`;
  function renderDrill(id) {
    if (!MAP) MAP = mapModel();
    const n = MAP.byId[id];
    if (!n) { netDrill = null; return renderNet(); }
    const cx = 500, cy = 470;
    const at = (r, a) => [cx + r * Math.cos(a - Math.PI / 2), cy + r * Math.sin(a - Math.PI / 2)];
    // Inner ring: what this node branches into. Outer ring: majors linked to it from elsewhere.
    const inner = n.kind === "major"
      ? (MAP_SUBS[n.id] || []).map((name) => ({ kind: "sub", name, color: n.color }))
      : n.children;
    const own = new Set([n.id]);
    const down = (x) => (x.children || []).forEach((c) => { own.add(c.id); down(c); });
    down(n);
    const related = [];
    for (const [a, b] of MAP.links) {
      if (own.has(a.id) && !own.has(b.id) && !related.includes(b)) related.push(b);
      if (own.has(b.id) && !own.has(a.id) && !related.includes(a)) related.push(a);
    }
    related.sort((a, b) => a.angle - b.angle);
    const outer = related.slice(0, 18);
    const rIn = 215, rOut = 385;
    const place = (list, r, off) => list.map((x, i) => { const a = off + (i / list.length) * Math.PI * 2; const [x0, y0] = at(r, a); return { ...x, ref: x, a, px: x0, py: y0 }; });
    let ins = place(inner, rIn, 0), mids = [];
    const outs = place(outer, rOut, Math.PI / Math.max(outer.length, 1));
    if (n.kind === "area") {
      // Two levels: disciplines on an inner ring, their majors on the next, with gaps between disciplines.
      const slots = n.children.reduce((k, g) => k + g.children.length, 0) + n.children.length * 1.2;
      const step = (Math.PI * 2) / slots;
      let t = 0.6;
      ins = [];
      n.children.forEach((g, gi) => {
        const start = ins.length;
        g.children.forEach((m) => { const a = t * step; const [x0, y0] = at(rIn + 40, a); ins.push({ ...m, ref: m, a, px: x0, py: y0, hub: gi }); t += 1; });
        const a = (ins[start].a + ins.at(-1).a) / 2;
        const [x0, y0] = at(115, a);
        mids.push({ ...g, ref: g, a, px: x0, py: y0 });
        t += 1.2;
      });
    }
    const lab = (p, r, size, cls) => {
      const [lx, ly] = at(r, p.a);
      const right = Math.sin(p.a) >= -0.01;
      const anchor = Math.abs(Math.sin(p.a)) < 0.2 ? "middle" : right ? "start" : "end";
      const dy = Math.abs(Math.sin(p.a)) < 0.2 ? (Math.cos(p.a) > 0 ? -12 : 14) : 0;
      return `<text class="sch-dlabel ${cls}" x="${lx.toFixed(1)}" y="${(ly + dy).toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" font-size="${size}">${esc(p.name)}</text>`;
    };
    const vec = (p) => `--dx:${(cx - p.px).toFixed(1)}px;--dy:${(cy - p.py).toFixed(1)}px`;
    const edgeIn = (mids.length
      ? mids.map((g, i) => `<path class="sch-dedge" pathLength="1" style="--c:${n.color};--i:${i}" d="M${cx} ${cy} L${g.px.toFixed(1)} ${g.py.toFixed(1)}"/>`).join("")
        + ins.map((p, i) => { const g = mids[p.hub]; return `<path class="sch-dedge" pathLength="1" style="--c:${n.color};--i:${i + 2}" d="M${g.px.toFixed(1)} ${g.py.toFixed(1)} Q${at(rIn * .75, p.a).map((v) => v.toFixed(1)).join(" ")} ${p.px.toFixed(1)} ${p.py.toFixed(1)}"/>`; }).join("")
      : ins.map((p, i) => `<path class="sch-dedge" pathLength="1" style="--c:${n.color};--i:${i}" d="M${cx} ${cy} Q${at(rIn * .55, p.a + .25).map((v) => v.toFixed(1)).join(" ")} ${p.px.toFixed(1)} ${p.py.toFixed(1)}"/>`).join(""));
    const edgeOut = outs.map((p, i) => {
      const host = ins.reduce((best, q) => Math.abs(Math.atan2(Math.sin(q.a - p.a), Math.cos(q.a - p.a))) < Math.abs(Math.atan2(Math.sin(best.a - p.a), Math.cos(best.a - p.a))) ? q : best, ins[0] || { px: cx, py: cy, a: p.a });
      return `<path class="sch-dedge is-out" pathLength="1" style="--c:${p.color};--i:${i + ins.length}" d="M${host.px.toFixed(1)} ${host.py.toFixed(1)} Q${at((rIn + rOut) / 2, (host.a + p.a) / 2).map((v) => v.toFixed(1)).join(" ")} ${p.px.toFixed(1)} ${p.py.toFixed(1)}"/>`;
    }).join("");
    const nodeIn = ins.map((p, i) => {
      const kid = p.ref;
      const attrs = kid.kind === "sub"
        ? `data-sch-topic="${esc(kid.name)}" data-m="${n.id}"`
        : `data-sch-drill="${kid.id}"`;
      return `<g class="sch-dnode is-in${kid.field ? " has-roadmap" : ""}" ${attrs} tabindex="0" role="button" style="--c:${p.color};--i:${i};${vec(p)}"><circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${kid.kind === "sub" ? 6 : 8}"/>${lab(p, (mids.length ? rIn + 40 : rIn) + 16, mids.length ? 15.5 : 18, "is-in")}</g>`;
    }).join("");
    const nodeMid = mids.map((p, i) => `<g class="sch-dnode is-mid" data-sch-drill="${p.ref.id}" tabindex="0" role="button" style="--c:${p.color};--i:${i};${vec(p)}"><circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="7"/>${lab(p, 135, 15.5, "is-mid")}</g>`).join("");
    const nodeOut = outs.map((p, i) => `<g class="sch-dnode is-out" data-sch-drill="${p.ref.id}" tabindex="0" role="button" style="--c:${p.color};--i:${i + ins.length};${vec(p)}"><circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="4.5"/>${lab(p, rOut + 12, 15, "is-out")}</g>`).join("");
    const crumbs = [];
    for (let p = n.parent; p; p = p.parent) crumbs.unshift(p);
    const w = n.name.length * 11.5 + 48;
    const actions = n.kind !== "major" ? ""
      : (n.field ? `<button type="button" class="sch-net-open" data-sch-stack="${esc(n.field.id)}">Roadmap<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5"/></svg></button>` : "")
        + `<button type="button" class="sch-net-open is-ghost" data-sch-topic="${esc(n.name)}" data-m="${n.id}">Papers</button>`;
    return `
      <section class="sch-net is-drill" data-sch-net style="--c:${n.color}">
        <nav class="sch-drill-bar">
          <div class="sch-drill-crumbs">
            <button type="button" data-sch-drill="">Map</button>
            ${crumbs.map((p) => `<i aria-hidden="true"></i><button type="button" data-sch-drill="${p.id}">${esc(p.name)}</button>`).join("")}
            <i aria-hidden="true"></i><b>${esc(n.name)}</b>
          </div>
          <div class="sch-drill-actions">${actions}</div>
        </nav>
        <div class="sch-net-stage"><svg class="sch-net-svg" viewBox="-70 -50 1140 1040" role="img" aria-label="${esc(n.name)}: ${ins.length} sub-fields, ${outs.length} related">
          <circle class="sch-ring" cx="${cx}" cy="${cy}" r="${rIn}"/><circle class="sch-ring is-faint" cx="${cx}" cy="${cy}" r="${rOut}"/>
          <g>${edgeIn}${edgeOut}</g>
          <g>${nodeMid}${nodeIn}${nodeOut}</g>
          <g class="sch-dcore"><rect x="${(cx - w / 2).toFixed(1)}" y="${cy - 24}" width="${w.toFixed(1)}" height="48" rx="24"/><text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle">${esc(n.name)}</text></g>
        </svg></div>
        <p class="sch-drill-hint">${n.kind === "major" ? "Click a sub-field for its papers · an outer major to jump there" : "Click to go deeper"}</p>
      </section>`;
  }
  let stackTopic = null;
  const paperCache = new Map();
  /* Papers and journal lookups come from the site's own backend (/api/scholar-papers), which fetches
     OpenAlex once, falls back to Crossref, and stores every answer, so visitors never spend OpenAlex's
     small per-IP daily budget. The browser also keeps each answer for 6 hours. */
  const OA_TTL = 6 * 3600e3;
  function papersEndpoint() {
    if (["localhost", "127.0.0.1"].includes(location.hostname)) return "/api/scholar-papers";
    const base = window.COLUMBIA_AUTH?.scheduleApi;
    return new URL("/api/scholar-papers", base || location.origin).href;
  }
  async function scholarApi(kind, q) {
    const url = `${papersEndpoint()}?kind=${kind}&q=${encodeURIComponent(q)}`;
    const key = "sch-api:" + kind + "|" + q;
    try { const hit = JSON.parse(localStorage.getItem(key) || "null"); if (hit && Date.now() - hit.t < OA_TTL) return hit.d; } catch {}
    const r = await fetch(url);
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      throw Object.assign(new Error(String(r.status)), { limit: Boolean(body.limit) });
    }
    const d = await r.json();
    if (!d.stale) {
      const save = () => localStorage.setItem(key, JSON.stringify({ t: Date.now(), d }));
      try { save(); } catch {
        try { Object.keys(localStorage).filter((k) => k.startsWith("sch-api:") || k.startsWith("sch-oa:")).forEach((k) => localStorage.removeItem(k)); save(); } catch {}
      }
    }
    return d;
  }
  // Old browser-side OpenAlex answers are no longer used.
  try { Object.keys(localStorage).filter((k) => k.startsWith("sch-oa:")).forEach((k) => localStorage.removeItem(k)); } catch {}
  function fetchPapers(kind, q) {
    const key = kind + "|" + q;
    if (!paperCache.has(key)) {
      paperCache.set(key, scholarApi(kind, q).then((d) => d.list || []).catch((e) => { paperCache.delete(key); throw e; }));
    }
    return paperCache.get(key);
  }
  // Rough quartile from two-year mean citedness; thresholds differ by area because citation rates do.
  const Q_CUTS = { stem: [4, 2, 1], social: [3, 1.5, 0.7], hum: [1.2, 0.6, 0.3] };
  function venueBadge(w, band) {
    const src = w.primary_location?.source;
    if (w.type === "preprint" || src?.type === "repository" || w.primary_location?.version === "submittedVersion" && !src) return `<em class="sch-venue is-pre" title="Not yet peer reviewed">Preprint</em>`;
    if (src?.type === "conference") return `<em class="sch-venue is-conf" title="Peer-reviewed conference paper">Conference</em>`;
    if (src?.type === "journal" || src?.type === "book series") {
      if (w._if == null) return `<em class="sch-venue is-jnl">Journal</em>`;
      const cuts = Q_CUTS[band] || Q_CUTS.stem;
      const q = w._if >= cuts[0] ? 1 : w._if >= cuts[1] ? 2 : w._if >= cuts[2] ? 3 : 4;
      return `<em class="sch-venue is-jnl is-q${q}" title="Estimated from the journal's two-year mean citations (${w._if.toFixed(1)}) in OpenAlex. Not an official JCR or SJR quartile.">Journal · Q${q} est.</em>`;
    }
    if (w.type === "book" || w.type === "book-chapter") return `<em class="sch-venue">Book</em>`;
    return "";
  }
  const compact = (n) => n >= 1e4 ? Math.round(n / 1e3) + "k" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/.0$/, "") + "k" : String(n);
  /* ===== Research tools: sources and citations, saving, asking, outside search, use cases ===== */
  const LIB_KEY = "antivergil-scholar-library";
  const lib = (() => { try { const v = JSON.parse(localStorage.getItem(LIB_KEY) || "{}"); return { papers: Array.isArray(v.papers) ? v.papers : [], fields: Array.isArray(v.fields) ? v.fields : [] }; } catch { return { papers: [], fields: [] }; } })();
  const saveLib = () => { try { localStorage.setItem(LIB_KEY, JSON.stringify(lib)); } catch {} };
  const PAPERS = new Map();

  // A compact record of a paper: what citations and the Saved list need.
  function paperRecord(w) {
    const b = w.biblio || {};
    return {
      id: w.id, title: w.display_name || w.title || "", year: w.publication_year || "",
      date: w.publication_date || "", type: w.type || "",
      authors: (w.authorships || []).map((a) => a.author?.display_name).filter(Boolean).slice(0, 25),
      venue: w.primary_location?.source?.display_name || "",
      doi: String(w.doi || "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, ""),
      url: w.primary_location?.landing_page_url || w.id || "",
      volume: b.volume || "", issue: b.issue || "", pages: b.first_page ? b.first_page + (b.last_page && b.last_page !== b.first_page ? "–" + b.last_page : "") : "",
      cites: w.cited_by_count || 0, savedAt: Date.now(),
    };
  }
  const recordOf = (id) => lib.papers.find((p) => p.id === id) || (PAPERS.has(id) ? paperRecord(PAPERS.get(id)) : null);
  const splitName = (n) => { const parts = String(n).trim().split(/\s+/); const last = parts.pop() || ""; return { last, first: parts }; };
  const initials = (first) => first.map((f) => f.replace(/[^A-Za-zÀ-ÿ-]/g, "").split("-").map((x) => x[0] ? x[0].toUpperCase() + "." : "").join("-")).filter(Boolean).join(" ");
  const doiUrl = (d) => d.doi ? "https://doi.org/" + d.doi : d.url;
  function citeAPA(d) {
    const names = d.authors.map((a) => { const { last, first } = splitName(a); return last + (first.length ? ", " + initials(first) : ""); });
    const who = names.length === 0 ? "" : names.length === 1 ? names[0] : names.length <= 20 ? names.slice(0, -1).join(", ") + ", & " + names.at(-1) : names.slice(0, 19).join(", ") + ", … " + names.at(-1);
    const src = d.venue ? " " + d.venue + (d.volume ? ", " + d.volume : "") + (d.issue ? "(" + d.issue + ")" : "") + (d.pages ? ", " + d.pages : "") + "." : "";
    return (who ? who + " " : "") + "(" + (d.year || "n.d.") + "). " + d.title.replace(/\.$/, "") + "." + src + (doiUrl(d) ? " " + doiUrl(d) : "");
  }
  function citeMLA(d) {
    const a = d.authors.map(splitName);
    const full = (x) => x.first.join(" ") + " " + x.last;
    const who = !a.length ? "" : a.length === 1 ? a[0].last + ", " + a[0].first.join(" ") : a.length === 2 ? a[0].last + ", " + a[0].first.join(" ") + ", and " + full(a[1]) : a[0].last + ", " + a[0].first.join(" ") + ", et al";
    const parts = [d.venue, d.volume && "vol. " + d.volume, d.issue && "no. " + d.issue, d.year, d.pages && "pp. " + d.pages].filter(Boolean).join(", ");
    return (who ? who.replace(/\.$/, "") + ". " : "") + "“" + d.title.replace(/\.$/, "") + ".” " + (parts ? parts + ". " : "") + (d.doi ? "https://doi.org/" + d.doi + "." : d.url ? d.url + "." : "");
  }
  function bibKey(d) {
    const last = (splitName(d.authors[0] || "anon").last || "anon").normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase();
    const word = (d.title.toLowerCase().match(/[a-z]{4,}/g) || ["paper"]).find((w) => !/^(with|from|that|this|into|over|under|their|about)$/.test(w)) || "paper";
    return last + (d.year || "") + word;
  }
  function citeBib(d) {
    const kind = /book-chapter/.test(d.type) ? "incollection" : /book/.test(d.type) ? "book" : /preprint|posted/.test(d.type) ? "misc" : /proceedings|conference/.test(d.type) ? "inproceedings" : "article";
    const f = (k, v) => v ? "  " + k + " = {" + String(v).replace(/[{}]/g, "") + "},\n" : "";
    return "@" + kind + "{" + bibKey(d) + ",\n" + f("title", d.title) + f("author", d.authors.join(" and ")) + f(kind === "inproceedings" ? "booktitle" : "journal", d.venue)
      + f("year", d.year) + f("volume", d.volume) + f("number", d.issue) + f("pages", String(d.pages).replace("–", "--")) + f("doi", d.doi) + (d.doi ? "" : f("url", d.url)) + "}";
  }
  const CITE_FORMATS = [["APA", citeAPA], ["MLA", citeMLA], ["BibTeX", citeBib]];
  let citeFormat = "APA";
  function closeCite() { document.querySelector(".sch-cite-pop")?.remove(); document.removeEventListener("keydown", citeKey); }
  function citeKey(e) { if (e.key === "Escape") closeCite(); }
  function openCite(button, d) {
    closeCite();
    const pop = document.createElement("div");
    pop.className = "sch-cite-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Cite this paper");
    const paint = () => {
      const fn = CITE_FORMATS.find(([k]) => k === citeFormat)[1];
      pop.innerHTML = '<div class="sch-cite-tabs" role="tablist">' + CITE_FORMATS.map(([k]) => '<button type="button" role="tab" data-cite-fmt="' + k + '" aria-selected="' + (k === citeFormat) + '">' + k + "</button>").join("") + "</div>"
        + '<pre class="sch-cite-text">' + esc(fn(d)) + "</pre>"
        + '<div class="sch-cite-foot"><span class="sch-cite-src">Source: ' + (d.doi ? '<a href="https://doi.org/' + esc(d.doi) + '" target="_blank" rel="noopener noreferrer">DOI ' + esc(d.doi) + "</a> · " : "")
        + '<a href="' + esc(String(d.id).replace("https://openalex.org/", "https://openalex.org/works/")) + '" target="_blank" rel="noopener noreferrer">OpenAlex record</a></span>'
        + '<button type="button" class="sch-cite-copy" data-cite-copy>Copy</button></div>';
    };
    paint();
    pop.addEventListener("click", (e) => {
      const t = e.target.closest("[data-cite-fmt]");
      if (t) { citeFormat = t.dataset.citeFmt; paint(); return; }
      const c = e.target.closest("[data-cite-copy]");
      if (c) navigator.clipboard?.writeText(pop.querySelector(".sch-cite-text").textContent).then(() => { c.textContent = "Copied"; setTimeout(() => { if (c.isConnected) c.textContent = "Copy"; }, 1400); });
    });
    document.body.append(pop);
    const r = button.getBoundingClientRect(), w = Math.min(420, innerWidth - 24);
    pop.style.width = w + "px";
    pop.style.left = Math.max(12, Math.min(r.right - w, innerWidth - w - 12)) + "px";
    const below = r.bottom + 8, h = pop.offsetHeight;
    pop.style.top = (below + h > innerHeight - 12 ? Math.max(12, r.top - h - 8) : below) + "px";
    setTimeout(() => document.addEventListener("keydown", citeKey));
  }
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest?.(".sch-cite-pop, [data-sch-cite]")) closeCite(); }, true);
  document.addEventListener("scroll", (e) => { if (!e.target.closest?.(".sch-cite-pop")) closeCite(); }, { capture: true, passive: true });

  function askAssistant(text) {
    const ai = window.AntivergilAI;
    if (!ai?.ask) return false;
    ai.open?.({ focus: false });
    setTimeout(() => ai.ask(text), 60);
    return true;
  }
  function toggleSave(id) {
    const i = lib.papers.findIndex((p) => p.id === id);
    if (i >= 0) lib.papers.splice(i, 1);
    else { const d = recordOf(id); if (!d) return; lib.papers.unshift(d); }
    saveLib();
    const on = i < 0;
    host.querySelectorAll('[data-sch-save="' + CSS.escape(id) + '"]').forEach((b) => { b.classList.toggle("is-on", on); b.textContent = on ? "Saved" : "Save"; b.setAttribute("aria-pressed", on); });
    paintSide();
    if (current === "library" && !on) renderBody();
  }
  const followed = (id) => lib.fields.some((f) => f.id === id);
  function followButton(field) {
    const on = followed(field.id);
    return '<button type="button" class="sch-follow' + (on ? " is-on" : "") + '" data-sch-follow="' + esc(field.id) + '" aria-pressed="' + on + '">' + (on ? "Following" : "Follow") + "</button>";
  }
  function toggleFollow(id) {
    const f = STACKS().find((x) => x.id === id);
    if (!f) return;
    const i = lib.fields.findIndex((x) => x.id === id);
    const today = new Date().toISOString().slice(0, 10);
    if (i >= 0) lib.fields.splice(i, 1);
    else lib.fields.unshift({ id: f.id, name: f.name, since: today, seen: today });
    saveLib();
    host.querySelectorAll('[data-sch-follow="' + CSS.escape(id) + '"]').forEach((b) => { b.outerHTML = followButton(f); });
    paintSide();
  }
  function downloadBib() {
    const text = lib.papers.map(citeBib).join("\n\n") + "\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/x-bibtex" }));
    a.download = "antivergil-saved.bib";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function handleResearchClick(event) {
    const t = event.target;
    const cite = t.closest("[data-sch-cite]");
    if (cite) { const d = recordOf(cite.dataset.schCite); if (d) openCite(cite, d); return true; }
    const save = t.closest("[data-sch-save]");
    if (save) { toggleSave(save.dataset.schSave); return true; }
    const rm = t.closest("[data-sch-unsave]");
    if (rm) { toggleSave(rm.dataset.schUnsave); return true; }
    const ap = t.closest("[data-sch-ask-paper]");
    if (ap) {
      const d = recordOf(ap.dataset.schAskPaper);
      if (d) askAssistant("Explain this paper for a student: “" + d.title + "” (" + [d.authors.slice(0, 3).join(", ") + (d.authors.length > 3 ? " et al." : ""), d.venue, d.year].filter(Boolean).join(", ") + (d.doi ? ", https://doi.org/" + d.doi : "") + "). What question does it answer, what did it find, and what should I read first to follow it? Cite only sources you can link.");
      return true;
    }
    const ac = t.closest("[data-sch-ask-concept]");
    if (ac) { askAssistant("In " + ac.dataset.field + " (" + ac.dataset.level + " level), explain “" + ac.dataset.schAskConcept + "” for a student: the core idea, one worked example, and one paper or textbook chapter to read, with a link."); return true; }
    const ak = t.closest("[data-sch-ask-course]");
    if (ak) { askAssistant("How does " + ak.dataset.schAskCourse + " (" + ak.dataset.title + ") prepare me for research? Read its course details, then tell me which Scholar fields it leads into and what to take before and after it."); return true; }
    const fol = t.closest("[data-sch-follow]");
    if (fol) { toggleFollow(fol.dataset.schFollow); return true; }
    const uc = t.closest("[data-sch-usecase]");
    if (uc) { const i = Number(uc.dataset.schUsecase); useCase = useCase === i ? -1 : i; const box = host.querySelector(".sch-net-intro"); if (box) box.outerHTML = introMarkup(); return true; }
    const go2 = t.closest("[data-sch-uc-go]");
    if (go2) {
      const k = go2.dataset.schUcGo;
      if (k === "search") { const input = host.querySelector("[data-sch-search]"); input?.focus(); }
      else if (k === "library") go("library");
      else if (k === "area") { netDrill = MAP?.areas?.[0]?.id || null; renderBody(); }
      return true;
    }
    if (t.closest("[data-sch-bib]")) { downloadBib(); return true; }
    return false;
  }

  /* Outside search that fits the field: PubMed for biology, NBER and SSRN for economics, PhilPapers for philosophy … */
  const SRC = {
    arxiv: ["arXiv", (q) => "https://arxiv.org/search/?searchtype=all&query=" + q],
    s2: ["Semantic Scholar", (q) => "https://www.semanticscholar.org/search?q=" + q],
    gs: ["Google Scholar", (q) => "https://scholar.google.com/scholar?q=" + q],
    oa: ["OpenAlex", (q) => "https://openalex.org/works?search=" + q],
    pubmed: ["PubMed", (q) => "https://pubmed.ncbi.nlm.nih.gov/?term=" + q],
    biorxiv: ["bioRxiv", (q) => "https://www.biorxiv.org/search/" + q],
    medrxiv: ["medRxiv", (q) => "https://www.medrxiv.org/search/" + q],
    nber: ["NBER", (q) => "https://www.nber.org/search?q=" + q],
    ssrn: ["SSRN", (q) => "https://papers.ssrn.com/sol3/results.cfm?txtKey_Words=" + q],
    repec: ["IDEAS/RePEc", (q) => "https://ideas.repec.org/cgi-bin/htsearch?q=" + q],
    phil: ["PhilPapers", (q) => "https://philpapers.org/s/" + q],
    acl: ["ACL Anthology", (q) => "https://www.google.com/search?q=site%3Aaclanthology.org+" + q],
    dblp: ["dblp", (q) => "https://dblp.org/search?q=" + q],
    ads: ["NASA ADS", (q) => "https://ui.adsabs.harvard.edu/search/q=" + q],
    inspire: ["INSPIRE-HEP", (q) => "https://inspirehep.net/literature?q=" + q],
    chemrxiv: ["ChemRxiv", (q) => "https://chemrxiv.org/engage/chemrxiv/search-dashboard?text=" + q],
    zbmath: ["zbMATH", (q) => "https://zbmath.org/?q=" + q],
    jstor: ["JSTOR", (q) => "https://www.jstor.org/action/doBasicSearch?Query=" + q],
    muse: ["Project MUSE", (q) => "https://muse.jhu.edu/search?action=search&query=content:" + q],
    eric: ["ERIC", (q) => "https://eric.ed.gov/?q=" + q],
    psyarxiv: ["PsyArXiv", (q) => "https://osf.io/preprints/psyarxiv/discover?q=" + q],
    socarxiv: ["SocArXiv", (q) => "https://osf.io/preprints/socarxiv/discover?q=" + q],
    ieee: ["IEEE Xplore", (q) => "https://ieeexplore.ieee.org/search/searchresult.jsp?queryText=" + q],
  };
  const FIELD_SRC = {
    llm: "acl arxiv s2", "speech-and-audio": "acl arxiv ieee", literature: "jstor muse acl",
    generative: "arxiv s2 dblp", "computer-vision": "arxiv s2 dblp", rl: "arxiv s2 dblp", robotics: "arxiv ieee s2", safety: "arxiv s2",
    systems: "dblp arxiv s2", crypto: "dblp arxiv", "algorithms-and-theory": "dblp arxiv", "programming-languages": "dblp arxiv", databases: "dblp arxiv",
    "networks-and-distributed": "dblp ieee arxiv", "computer-graphics": "dblp arxiv", "recommender-systems": "dblp arxiv", "autonomous-vehicles": "arxiv ieee", design: "dblp arxiv",
    bio: "pubmed biorxiv arxiv", genomics: "pubmed biorxiv", neuro: "pubmed biorxiv psyarxiv", "public-health": "pubmed medrxiv", "biomedical-engineering": "pubmed ieee",
    "ecology-and-evolution": "biorxiv pubmed", quantum: "arxiv inspire", physics: "arxiv inspire ads", astrophysics: "ads arxiv",
    chemistry: "chemrxiv pubmed", "materials-science": "arxiv chemrxiv", "chemical-engineering": "chemrxiv", "climate-science": "ads arxiv", "earth-science": "ads arxiv", oceanography: "ads",
    "pure-mathematics": "arxiv zbmath", "applied-mathematics": "arxiv zbmath", foundations: "arxiv zbmath", causal: "arxiv ssrn", "operations-research": "arxiv ssrn",
    "electrical-engineering": "ieee arxiv", "signal-processing": "ieee arxiv", semiconductors: "ieee arxiv", "energy-systems": "ieee arxiv", aerospace: "ieee arxiv",
    econ: "nber ssrn repec", finance: "ssrn nber repec", management: "ssrn", marketing: "ssrn", law: "ssrn jstor", "public-policy": "ssrn nber", "intl-relations": "ssrn jstor",
    polisci: "ssrn socarxiv jstor", sociology: "socarxiv jstor ssrn", "urban-studies": "ssrn jstor", anthropology: "jstor socarxiv",
    psych: "psyarxiv pubmed", "cognitive-science": "psyarxiv arxiv", education: "eric ssrn",
    philosophy: "phil jstor", history: "jstor muse", art: "jstor muse", classics: "jstor muse", "religious-studies": "jstor muse", archaeology: "jstor",
    "comparative-lit": "jstor muse", "translation-studies": "jstor muse", "east-asian-studies": "jstor muse", music: "jstor muse", "film-and-media": "jstor muse",
    "theatre-and-dance": "jstor muse", "studio-art": "jstor muse", photography: "jstor", architecture: "jstor", "graphic-design": "jstor", "game-design": "dblp jstor",
  };
  function extSources(id, band, q) {
    const keys = (FIELD_SRC[id] || (band === "hum" ? "jstor muse" : band === "social" ? "ssrn jstor" : "arxiv s2")).split(" ");
    for (const k of ["gs", "oa"]) if (!keys.includes(k)) keys.push(k);
    return keys.slice(0, 5).map((k) => [SRC[k][0], SRC[k][1](encodeURIComponent(q))]);
  }

  /* The globe's front door: one line on what Scholar is for, then four ways in. */
  let useCase = -1;
  const USE_CASES = [
    ["Get into a field", ["Pick an area on the globe.", "Open its roadmap: four levels, foundations to frontier.", "Follow it to collect new papers in Saved."], ["area", "Browse areas"]],
    ["Find papers", ["Search Scholar for a topic.", "Each paper shows its source and a ready citation.", "Save the ones you mean to read."], ["search", "Search papers"]],
    ["Pick courses", ["Each roadmap level lists this term's courses.", "Add one to your schedule with +.", "Course cards show the fields they lead into."], ["library", "Courses for my fields"]],
    ["Write a literature review", ["Save papers as you read.", "Export them all as BibTeX.", "Ask the assistant to compare them."], ["library", "Open Saved"]],
  ];
  // The globe home stays clean: no intro overlay.
  function introMarkup() {
    return "";
  }


  /* Saved: papers you kept, fields you follow (with new papers since you last looked) and the courses that lead there. */
  const fmtDay = (iso) => iso ? new Date(iso + "T00:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }) : "";
  function savedPaper(d) {
    return '<li class="sch-paper is-saved">'
      + '<span class="sch-paper-acts"><button type="button" data-sch-cite="' + esc(d.id) + '">Cite</button><button type="button" data-sch-ask-paper="' + esc(d.id) + '">Ask</button><button type="button" data-sch-unsave="' + esc(d.id) + '">Remove</button></span>'
      + '<a class="sch-paper-t" href="' + esc(doiUrl(d)) + '" target="_blank" rel="noopener noreferrer">' + esc(d.title) + "</a>"
      + '<span class="sch-paper-m">' + (d.venue ? '<span class="sch-paper-v">' + esc(d.venue) + "</span>" : "") + (d.authors[0] ? "<span>" + esc(d.authors[0] + (d.authors.length > 1 ? " et al." : "")) + "</span>" : "") + "</span>"
      + '<span class="sch-paper-f"><span>' + esc(d.year) + "</span>" + (d.cites ? "<span>" + compact(d.cites) + " cited</span>" : "") + "</span></li>";
  }
  function renderLibrary() {
    const fields = lib.fields.map((f) => {
      const cs = coursesFor(f.id, f.name).filter((m) => m.score >= 3).slice(0, 4);
      return '<article class="sch-lib-field" style="--c:' + mapColorOf(f.id) + '">'
        + '<header><button type="button" class="sch-lib-name" data-sch-stack="' + esc(f.id) + '">' + esc(f.name) + "</button><small>Following since " + fmtDay(f.since) + "</small>" + followButton(f) + "</header>"
        + '<div class="sch-lib-cols"><div><h4>New papers <small data-sch-lib-count="' + esc(f.id) + '"></small></h4><div data-sch-lib-new="' + esc(f.id) + '"><div class="sch-paper-skel"><i></i><i></i></div></div></div>'
        + (cs.length ? '<div><h4>Courses this term</h4><ul class="sch-courses">' + cs.map(courseRow).join("") + "</ul></div>" : "") + "</div></article>";
    }).join("");
    return '<section class="sch-lib">'
      + '<header class="sch-lib-head"><h2>Saved</h2><p>Papers you kept, fields you follow, and the courses that lead there. Saved on this device.</p></header>'
      + '<section class="sch-lib-block"><div class="sch-lib-bar"><h3>Fields</h3></div>'
      + (fields || '<p class="sch-lib-empty">Open any roadmap and press <b>Follow</b>. New papers in that field will collect here.</p>') + "</section>"
      + '<section class="sch-lib-block"><div class="sch-lib-bar"><h3>Papers <small>' + (lib.papers.length || "") + "</small></h3>"
      + (lib.papers.length ? '<button type="button" class="sch-lib-export" data-sch-bib>Export BibTeX</button>' : "") + "</div>"
      + (lib.papers.length ? '<div class="sch-topic"><div class="sch-topic-col"><ol>' + lib.papers.map(savedPaper).join("") + "</ol></div></div>"
        : '<p class="sch-lib-empty">Press <b>Save</b> on any paper. Saved papers can be cited one by one or exported together as BibTeX.</p>') + "</section></section>";
  }
  function loadLibrary() {
    const today = new Date().toISOString().slice(0, 10);
    lib.fields.forEach((f) => {
      const box = host.querySelector('[data-sch-lib-new="' + CSS.escape(f.id) + '"]');
      if (!box) return;
      fetchPapers("new", f.name).then((list) => {
        if (!box.isConnected) return;
        list.forEach((w) => { w._fresh = true; });
        const fresh = list.filter((w) => (w.publication_date || "") > (f.seen || ""));
        const count = host.querySelector('[data-sch-lib-count="' + CSS.escape(f.id) + '"]');
        if (count) count.textContent = fresh.length ? fresh.length + " since " + fmtDay(f.seen) : "nothing new since " + fmtDay(f.seen);
        const show = (fresh.length ? fresh : list).slice(0, 4);
        box.innerHTML = show.length ? '<div class="sch-topic"><div class="sch-topic-col"><ol>' + show.map((w) => paperItem(w, "stem")).join("") + "</ol></div></div>" : '<p class="sch-j-state">No recent papers.</p>';
        f.seen = today; saveLib();
      }, () => { if (box.isConnected) box.innerHTML = '<p class="sch-j-state">Couldn’t reach the paper index.</p>'; });
    });
  }

  /* Fact check: links in the assistant's answers are looked up in OpenAlex. A DOI or arXiv id that
     doesn't exist, or that points to a different paper than the link text names, is marked. */
  const checked = new Map();
  function lookupWork(href) {
    let doi = (href.match(/doi\.org\/(10\.[^\s?#]+)/i) || [])[1];
    const ax = (href.match(/arxiv\.org\/(?:abs|pdf)\/([\w.\-\/]+?)(?:v\d+)?(?:\.pdf)?(?:[?#]|$)/i) || [])[1];
    if (!doi && ax) doi = "10.48550/arXiv." + ax;
    if (!doi) return null;
    doi = decodeURIComponent(doi).replace(/[).,;]+$/, "");
    const key = doi.toLowerCase();
    if (!checked.has(key)) checked.set(key, fetch("https://api.openalex.org/works/doi:" + encodeURIComponent(doi) + "?select=id,display_name,publication_year")
      .then((r) => r.status === 404 ? { missing: true } : r.ok ? r.json() : { unknown: true }).catch(() => ({ unknown: true })));
    return checked.get(key);
  }
  const words = (t) => new Set(String(t).toLowerCase().match(/[a-z0-9]{4,}/g) || []);
  function markLink(a) {
    if (a.dataset.schChecked) return;
    const p = lookupWork(a.href);
    if (!p) return;
    a.dataset.schChecked = "1";
    p.then((w) => {
      if (!a.isConnected || w.unknown) return;
      const tag = document.createElement("span");
      tag.className = "sch-fact";
      const text = a.textContent.trim();
      const mismatch = !w.missing && text.length > 24 && !/^https?:/.test(text) && (() => { const A = words(text), B = words(w.display_name); let hit = 0; A.forEach((x) => { if (B.has(x)) hit++; }); return A.size > 2 && hit / A.size < 0.3; })();
      if (w.missing) { tag.classList.add("is-bad"); tag.textContent = "Not found"; tag.title = "This identifier isn't in OpenAlex. The citation may be wrong."; }
      else if (mismatch) { tag.classList.add("is-warn"); tag.textContent = "Different paper"; tag.title = "This link points to: " + w.display_name + (w.publication_year ? " (" + w.publication_year + ")" : ""); }
      else { tag.textContent = "Verified"; tag.title = w.display_name + (w.publication_year ? " (" + w.publication_year + ")" : "") + ", found in OpenAlex"; }
      a.after(tag);
    });
  }
  let factTimer = 0;
  new MutationObserver(() => {
    clearTimeout(factTimer);
    factTimer = setTimeout(() => {
      document.querySelectorAll('#antivergil-ai a[href*="doi.org/10."]:not([data-sch-checked]), #antivergil-ai a[href*="arxiv.org/abs/"]:not([data-sch-checked]), #antivergil-ai a[href*="arxiv.org/pdf/"]:not([data-sch-checked])').forEach(markLink);
    }, 700);
  }).observe(document.documentElement, { childList: true, subtree: true });

  function paperItem(w, band) {
    const authors = (w.authorships || []).map((a) => a.author?.display_name).filter(Boolean);
    const who = authors.length ? authors[0] + (authors.length > 1 ? " et al." : "") : "";
    const venue = w.primary_location?.source?.display_name || "";
    const href = w.doi || w.primary_location?.landing_page_url || w.id;
    const pdf = w.open_access?.oa_url;
    const date = w._fresh && w.publication_date ? new Date(w.publication_date + "T00:00:00").toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" }) : w.publication_year || "";
    const cites = w.cited_by_count || 0;
    if (w.id) PAPERS.set(w.id, w);
    const saved = lib.papers.some((p) => p.id === w.id);
    const acts = w.id ? `<span class="sch-paper-acts"><button type="button" data-sch-cite="${esc(w.id)}">Cite</button><button type="button" data-sch-save="${esc(w.id)}" class="${saved ? "is-on" : ""}" aria-pressed="${saved}">${saved ? "Saved" : "Save"}</button><button type="button" data-sch-ask-paper="${esc(w.id)}">Ask</button></span>` : "";
    return `<li class="sch-paper">${acts}
      <a class="sch-paper-t" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="${esc(w.display_name)}">${esc(w.display_name)}</a>
      <span class="sch-paper-m">${venueBadge(w, band)}${venue ? `<span class="sch-paper-v">${esc(venue)}</span>` : ""}${who ? `<span>${esc(who)}</span>` : ""}</span>
      <span class="sch-paper-f"><span>${date}</span>${cites ? `<span>${compact(cites)} cited</span>` : ""}${pdf ? `<a href="${esc(pdf)}" target="_blank" rel="noopener noreferrer">PDF</a>` : ""}</span>
    </li>`;
  }
  function loadTopicPapers() {
    host.querySelectorAll("[data-sch-papers]").forEach((box) => {
      const kind = box.dataset.schPapers, q = box.dataset.q;
      fetchPapers(kind, q).then((list) => {
        if (box.dataset.q !== q || !box.isConnected) return;
        if (kind === "new") list.forEach((w) => { w._fresh = true; });
        box.innerHTML = list.length ? `<ol>${list.map((w) => paperItem(w, box.dataset.band)).join("")}</ol>` : `<p class="sch-j-state">No papers found.</p>`;
      }, (e) => { if (box.isConnected) box.innerHTML = e?.limit
        ? `<p class="sch-j-state">Papers for this topic aren't stored yet and the paper index is busy. Try again later, or use the links under Search elsewhere.</p>`
        : `<p class="sch-j-state">Couldn't reach the paper index. Try again in a moment.</p>`; });
    });
  }
  function renderTopic() {
    if (!MAP) MAP = mapModel();
    const n = MAP.byId[stackTopic.m];
    if (!n) { stackTopic = null; return renderNet(); }
    const t = stackTopic.t, isMajor = t === n.name;
    const areaName = (() => { let p = n; while (p.parent) p = p.parent; return p.name; })();
    const band = /Social/.test(areaName) ? "social" : /Humanities|Arts/.test(areaName) ? "hum" : "stem";
    const subs = MAP_SUBS[n.id] || [];
    const q = isMajor ? n.name : `${t.replace(/&/g, " ")} ${n.name.replace(/&/g, " ")}`;
    const crumbs = [];
    for (let p = n.parent; p; p = p.parent) crumbs.unshift(p);
    const related = MAP.links.filter(([a, b]) => a === n || b === n).map(([a, b]) => a === n ? b : a);
    const ext = extSources(n.field?.id || n.id, band, q);
    const skeleton = `<div class="sch-paper-skel"><i></i><i></i><i></i><i></i></div>`;
    return `
      <section class="sch-topic" style="--c:${n.color}">
        <nav class="sch-drill-bar is-static">
          <div class="sch-drill-crumbs">
            <button type="button" data-sch-drill="">Map</button>
            ${crumbs.map((p) => `<i aria-hidden="true"></i><button type="button" data-sch-drill="${p.id}">${esc(p.name)}</button>`).join("")}
            <i aria-hidden="true"></i><button type="button" data-sch-drill="${n.id}">${esc(n.name)}</button>
            <i aria-hidden="true"></i><b>${esc(isMajor ? "Papers" : t)}</b>
          </div>
          <div class="sch-drill-actions">${n.field ? `<button type="button" class="sch-net-open" data-sch-stack="${esc(n.field.id)}">Roadmap<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5"/></svg></button>` : ""}</div>
        </nav>
        <header class="sch-topic-head">
          <h3>${esc(isMajor ? n.name : t)}<span>${isMajor ? "Papers" : `in ${esc(n.name)}`}</span></h3>
        </header>
        ${subs.length ? `<div class="sch-topic-chips">${isMajor ? "" : `<button type="button" data-sch-topic="${esc(n.name)}" data-m="${n.id}">All</button>`}${subs.map((x) => `<button type="button" data-sch-topic="${esc(x)}" data-m="${n.id}"${x === t ? ' class="is-on" aria-current="true"' : ""}>${esc(x)}</button>`).join("")}</div>` : ""}
        <div class="sch-topic-cols">
          <section class="sch-topic-col"><h4>Most cited</h4><div data-sch-papers="key" data-band="${band}" data-q="${esc(q)}">${skeleton}</div></section>
          <section class="sch-topic-col"><h4>Latest <small>last 4 months · newest first</small></h4><div data-sch-papers="new" data-band="${band}" data-q="${esc(q)}">${skeleton}</div></section>
        </div>
        <footer class="sch-topic-foot">
          ${related.length ? `<div><h4>Related majors</h4><div class="sch-topic-chips is-related">${related.map((r) => `<button type="button" data-sch-drill="${r.id}" style="--c:${r.color}">${esc(r.name)}</button>`).join("")}</div></div>` : ""}
          ${(() => { const cs = coursesFor(n.field?.id || n.id, n.name).filter((m) => m.score >= 3).slice(0, 6); return cs.length ? `<div><h4>Take it at Columbia</h4><ul class="sch-courses is-row">${cs.map(courseRow).join("")}</ul></div>` : ""; })()}
          <div><h4>Search elsewhere <small>for ${esc(n.name)}</small></h4><div class="sch-topic-ext">${ext.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${l}</a>`).join("")}</div></div>
        </footer>
        <p class="sch-topic-note">Papers from OpenAlex, an open index of scholarly work. Journal quartiles are estimates from citation rates, not official JCR or SJR rankings.</p>
      </section>`;
  }
  // Each map view, roadmap and topic has its own address: /scholar/stacks/?f=llm, ?m=g-design, ?m=llm&t=agents-and-tool-use.
  function syncStackUrl() {
    if (current !== "stacks" || query) return;
    const p = new URLSearchParams();
    if (stackTopic && MAP?.byId[stackTopic.m]) pushRecent({ m: stackTopic.m, t: stackTopic.t, name: stackTopic.t, c: MAP.byId[stackTopic.m].color });
    else if (stackField) { const fld = STACKS().find((x) => x.id === stackField); if (fld) pushRecent({ f: fld.id, name: fld.name, c: mapColorOf(fld.id) }); }
    if (stackTopic) { p.set("m", stackTopic.m); if (MAP?.byId[stackTopic.m]?.name !== stackTopic.t) p.set("t", slug(stackTopic.t)); else p.set("t", "papers"); }
    else if (stackField) p.set("f", stackField);
    else if (netDrill) p.set("m", netDrill);
    const url = pathOf("stacks") + (p.toString() ? `?${p}` : "");
    if (location.pathname + location.search !== url) history.replaceState(history.state, "", url);
  }
  function readStackUrl() {
    const p = new URLSearchParams(location.search);
    if (!MAP) MAP = mapModel();
    const m = p.get("m"), t = p.get("t"), f = p.get("f");
    stackField = null; stackTopic = null; netDrill = null;
    if (f && STACKS().some((x) => x.id === f)) stackField = f;
    else if (m && MAP.byId[m]) {
      if (t) {
        const name = t === "papers" ? MAP.byId[m].name : (MAP_SUBS[m] || []).find((x) => slug(x) === t);
        if (name) stackTopic = { m, t: name }; else netDrill = m;
      } else netDrill = m;
    }
  }
  let netPinned = null;
  function netFocus(net, id) {
    if (!net || !MAP) return;
    id = id || netPinned;
    const n = id && MAP.byId[id];
    const near = n ? mapNeighbours(n) : null;
    net._near = near; net._focusId = id; net._redraw?.();
    net.querySelectorAll(".sch-edge").forEach((e) => {
      const on = !!near && near.has(e.dataset.a) && near.has(e.dataset.b) && (e.classList.contains("is-tree") || e.dataset.a === id || e.dataset.b === id || n.kind !== "major");
      e.classList.toggle("is-on", on);
    });
    net.querySelectorAll(".sch-node").forEach((x) => x.classList.toggle("is-on", !!near && near.has(x.dataset.node)));
    net.classList.toggle("is-focus", !!n);
    const info = net.querySelector("[data-sch-net-info]");
    if (!info) return;
    info.innerHTML = netInfo(n);
    info.classList.toggle("is-shown", !!n);
    const dot = n && net.querySelector(`[data-node="${CSS.escape(n.id)}"] .sch-node-dot`);
    if (!dot) return;
    // Dock the card in the corner farthest from the focused field and everything it connects to, so it never covers them.
    const box = net.getBoundingClientRect(), w = info.offsetWidth, h = info.offsetHeight, pad = 14;
    const pts = [...net.querySelectorAll(".sch-node.is-on:not(.is-back) .sch-node-dot, .sch-node.is-on:not(.is-back) text")].map((el) => el.getBoundingClientRect())
      .filter((r) => r.width || r.height).map((r) => [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top, r.width / 2]);
    const own = dot.getBoundingClientRect(); pts.push([own.left + own.width / 2 - box.left, own.top + own.height / 2 - box.top, 0]);
    const corners = [[box.width - w - pad, pad], [pad, pad], [box.width - w - pad, box.height - h - pad], [pad, box.height - h - pad]];
    let best = corners[0], bestD = -1;
    for (const [x, y] of corners) {
      let d = Infinity;
      for (const [px, py, pr] of pts) { const dx = Math.max(x - px, 0, px - (x + w)), dy = Math.max(y - py, 0, py - (y + h)); d = Math.min(d, Math.hypot(dx, dy) - pr); }
      if (d > bestD + 8) { bestD = d; best = [x, y]; }
    }
    const left = best[0], top = best[1];
    info.style.left = left + "px";
    info.style.top = top + "px";
  }

  function renderStacks() {
    const fields = STACKS();
    if (stackTopic) return renderTopic();
    if (fields.length && !fields.some((f) => f.id === stackField)) return netDrill ? renderDrill(netDrill) : renderNet();
    const field = fields.find((f) => f.id === stackField) || fields[0];
    if (!field) return `${sectionHead("Section 01", "Research stacks", "")}<p class="sch-j-state">The field map didn't load. Refresh to try again.</p>`;
    const [, color] = styled(FIELD_STYLE, field.id);
    return `
      ${sectionHead("Section 01", "Research stacks", `${fields.length} of the most active research fields, each mapped from first principles to the PhD frontier: the concepts, tool stack, papers and courses at every level.`)}
      <div class="sch-levels">${LEVELS.map(([key, name, who], i) => `<div class="sch-level-key is-l${i + 1}"><span class="sch-rung-badge">${key}</span><b>${name}</b><small>${who}</small></div>`).join("")}</div>
      <div class="sch-field-grid">
        ${fields.map((f) => `
          <button type="button" class="sch-field${f.id === field.id ? " is-active" : ""}" data-sch-stack="${esc(f.id)}" style="--c:${styled(FIELD_STYLE, f.id)[1]}" aria-pressed="${f.id === field.id}">
            ${fieldTile(f)}
            <span class="sch-field-text"><small class="sch-code">${esc(f.code)}</small><b>${esc(f.name)}</b><span class="sch-field-tools">${fieldTools(f)}</span></span>
          </button>`).join("")}
      </div>
      <section class="sch-stack" id="sch-stack-detail" style="--c:${color}">
        ${stackHero(field)}
        <header class="sch-stack-head">
          ${fieldTile(field, "is-lg")}
          <div>
            <p class="sch-code">${esc(field.code)}</p>
            <h3>${esc(field.name)}</h3>
            <p class="sch-stack-why">${esc(field.why)}</p>
          </div>
        </header>
        ${stackTabs(field)}
        ${stackTab === "papers" ? papersDrawer(field) : `<div class="sch-ladder">${field.levels.map((l, i) => rung(l, i, field)).join("")}</div>`}
      </section>`;
  }

  function pickStack(id) {
    if (!STACKS().some((f) => f.id === id)) return;
    if (current !== "stacks") go("stacks");
    stackField = id;
    stackTopic = null;
    renderBody();
    const detail = host.querySelector("#sch-stack-detail");
    if (detail) requestAnimationFrame(() => detail.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function masthead() {
    return `
      <header class="sch-mast">
        <label class="sch-search">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m13.2 13.2 3.6 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
            <input type="search" data-sch-search placeholder="Search fields, resources and journals" value="${esc(query)}" aria-label="Search Scholar" />
          </label>
        <nav class="sch-tabs" aria-label="Scholar sections">
          ${SECTIONS.map((s) => `<a href="${pathOf(s.id)}" data-sch-go="${s.id}" ${s.id === current && !query ? 'aria-current="page"' : ""}>${esc(s.label)}</a>`).join("")}
        </nav>
      </header>`;
  }

  function sectionHead(kicker, title, lede) {
    return `<div class="sch-head"><p class="sch-kicker">${esc(kicker)}</p><h2>${esc(title)}</h2>${lede ? `<p class="sch-lede">${lede}</p>` : ""}</div>`;
  }

  function weekIndex(length) {
    const week = Math.floor(Date.now() / (7 * 24 * 3600 * 1000));
    return week % length;
  }

  function renderOverview() {
    const featured = METHODS[weekIndex(METHODS.length)];
    const cards = [
      ["stacks", "Research stacks", `${STACKS().length} fields · 4 levels`, "Every hot field mapped from first principles to the PhD frontier: concepts, tools, papers, courses."],
      ["resources", "Resources", `${RESOURCES.reduce((n, g) => n + g.items.length, 0)} tools`, "Databases, preprint servers, reference managers and writing guides, chosen and explained."],
      ["methods", "Study methods", `${METHODS.length} methods`, "Techniques with research behind them, each with steps and the study it comes from."],
      ["tutorials", "Tutorials", `${TUTORIALS.length} guides`, "Step-by-step: read a paper, write a literature review, start LaTeX, pick a journal."],
      ["journals", "Journal finder", "200k+ journals", "Look up any journal's impact, h-index and open-access status, and its SJR quartile."],
      ["archive", "Student archive", "Opening soon", "Preprints and course projects by students, with a PDF reader and open review."],
      ["guidelines", "Guidelines", `${GUIDELINES.length} principles`, "How we post, cite, review and correct, together."],
    ];
    return `
      <section class="sch-lead">
        <div class="sch-lead-text">
          <p class="sch-kicker">Editor's note</p>
          <h2>Everything a student researcher needs, in one place.</h2>
          <p>Scholar collects the tools, habits and venues that make academic work easier, from your first literature search to your first submission. Every recommendation links to its source.</p>
          <div class="sch-lead-actions">
            <a class="sch-btn is-primary" href="/scholar/stacks/" data-sch-go="stacks">Explore research stacks</a>
            <a class="sch-btn" href="/scholar/journals/" data-sch-go="journals">Find a journal</a>
            <a class="sch-btn" href="/scholar/tutorials/" data-sch-go="tutorials">Start a tutorial</a>
          </div>
        </div>
        <aside class="sch-feature">
          ${tile(...styled(METHOD_STYLE, featured.id))}
          <p class="sch-kicker">Method of the week</p>
          <h3>${esc(featured.name)}</h3>
          <p>${esc(featured.summary)}</p>
          <a href="/scholar/methods/" data-sch-go="methods" data-sch-anchor="${featured.id}">Read the method →</a>
        </aside>
      </section>
      <section class="sch-index">
        ${cards.map(([id, title, meta, text], i) => `
          <a class="sch-index-card" href="${pathOf(id)}" data-sch-go="${id}">
            ${tile(...styled(SECTION_STYLE, id))}
            <span class="sch-index-meta">${esc(meta)}</span>
            <h3>${esc(title)}</h3>
            <p>${esc(text)}</p>
          </a>`).join("")}
      </section>`;
  }

  function renderResources() {
    const total = RESOURCES.reduce((n, g) => n + g.items.length, 0);
    return `
      <header class="sch-res2-head"><h2>Resources</h2>
        <nav class="sch-res2-jump">${RESOURCES.map((g) => `<a href="${pathOf("resources")}" data-sch-go="resources" data-sch-anchor="${g.id}" style="--c:${g.color}"><i></i>${esc(g.title)}</a>`).join("")}</nav>
      </header>
      <div class="sch-res2">
        ${RESOURCES.map((g) => `
          <section class="sch-res2-card" id="sch-${g.id}" style="--c:${g.color}">
            <header><i></i><h3>${esc(g.title)}</h3><small>${g.items.length}</small></header>
            <p class="sch-res2-lede">${esc(g.lede)}</p>
            <ul>${g.items.map((item) => `
              <li><a class="sch-res2-item" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">
                ${logo(hostOf(item.url), item.name, "is-sm")}
                <span><b>${esc(item.name)}</b>${item.tag ? `<em>${esc(item.tag)}</em>` : ""}<small>${esc(item.note)}</small></span>
              </a></li>`).join("")}</ul>
          </section>`).join("")}
      </div>`;
  }

  function renderMethods() {
    return `
      ${sectionHead("Section 03", "Study methods", "Ranked by the strength of the evidence behind them, after Dunlosky et al. (2013).")}
      <div class="sch-methods">
        ${METHODS.map((m, i) => `
          <article class="sch-method" id="sch-${m.id}">
            <header>${tile(...styled(METHOD_STYLE, m.id))}<span class="sch-chip">${esc(m.kicker)}</span></header>
            <h3>${esc(m.name)}</h3>
            <p class="sch-method-sum">${esc(m.summary)}</p>
            <ol>${m.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
            <p class="sch-method-when"><b>Use it for</b> ${esc(m.when)}</p>
            <p class="sch-cite">${m.source.url ? ext(m.source.url, `${esc(m.source.label)}${arrow}`) : esc(m.source.label)}</p>
          </article>`).join("")}
      </div>`;
  }

  function tutorialLinks(links) {
    if (!links.length) return "";
    return `<p class="sch-tut-links"><b>See also</b> ${links.map((l) => l.url
      ? ext(l.url, `${esc(l.label)}${arrow}`)
      : `<a href="${pathOf(l.section)}" data-sch-go="${l.section}" ${l.anchor ? `data-sch-anchor="${l.anchor}"` : ""}>${esc(l.label)}</a>`).join(" · ")}</p>`;
  }

  function renderTutorials() {
    return `
      ${sectionHead("Section 04", "Tutorials", "Short, practical guides. Open one and follow the steps.")}
      <div class="sch-tuts">
        ${TUTORIALS.map((t, i) => `
          <details class="sch-tut" id="sch-${t.id}" ${i === 0 ? "open" : ""}>
            <summary>
              ${tile(...styled(TUTORIAL_STYLE, t.id))}
              <span class="sch-tut-title"><b>${esc(t.title)}</b><small>${esc(t.summary)}</small></span>
              <span class="sch-tut-meta">${esc(t.level)} · ${t.minutes} min</span>
            </summary>
            <ol class="sch-steps">
              ${t.steps.map(([h, p]) => `<li><b>${esc(h)}</b><p>${esc(p)}</p></li>`).join("")}
            </ol>
            ${tutorialLinks(t.links)}
          </details>`).join("")}
      </div>`;
  }

  const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 2 : 0 }));

  function journalRow(j) {
    const issn = j.issn_l || (j.issn || [])[0] || "";
    const stats = j.summary_stats || {};
    const sjr = `https://www.scimagojr.com/journalsearch.php?q=${encodeURIComponent(issn ? issn.replace("-", "") : j.display_name)}`;
    const openalex = String(j.id || "").replace("https://openalex.org/", "https://openalex.org/sources/");
    const topic = (j.topics || [])[0]?.display_name || "";
    return `
      <tr>
        <td class="sch-j-name">
          <b>${esc(j.display_name)}</b>
          <small>${esc(j.host_organization_name || "Publisher not listed")}${issn ? ` · ISSN ${esc(issn)}` : ""}${topic ? ` · ${esc(topic)}` : ""}</small>
        </td>
        <td class="sch-num" data-label="h-index">${fmt(stats.h_index)}</td>
        <td class="sch-num" data-label="2-yr citedness">${fmt(stats["2yr_mean_citedness"])}</td>
        <td class="sch-num" data-label="Works">${fmt(j.works_count)}</td>
        <td data-label="Access">${j.is_in_doaj ? '<span class="sch-chip is-green">DOAJ open</span>' : j.is_oa ? '<span class="sch-chip is-green">Open access</span>' : '<span class="sch-chip">Subscription</span>'}${j.apc_usd ? `<small class="sch-apc">APC $${fmt(j.apc_usd)}</small>` : ""}</td>
        <td class="sch-j-links">
          ${ext(sjr, `Quartile${arrow}`, "sch-q")}
          ${j.homepage_url ? ext(j.homepage_url, `Site${arrow}`) : ""}
          ${openalex ? ext(openalex, `OpenAlex${arrow}`) : ""}
        </td>
      </tr>`;
  }

  function journalResults() {
    if (journals.loading) return `<p class="sch-j-state">Searching OpenAlex…</p>`;
    if (journals.error) return `<p class="sch-j-state is-error">${esc(journals.error)}</p>`;
    if (!journals.results) return `<p class="sch-j-state">Search for a journal by name or ISSN, or start from a field above.</p>`;
    if (!journals.results.length) return `<p class="sch-j-state">No journals match “${esc(journals.q)}”. Try a shorter name or an ISSN.</p>`;
    return `
      <p class="sch-j-count">${fmt(journals.total)} journal${journals.total === 1 ? "" : "s"} · showing the first ${journals.results.length}</p>
      <div class="sch-table-wrap">
        <table class="sch-table">
          <thead><tr><th>Journal</th><th class="sch-num" title="Articles with at least h citations each">h-index</th><th class="sch-num" title="Mean citations per article over two years, similar to an impact factor">2-yr citedness</th><th class="sch-num">Works</th><th>Access</th><th>Links</th></tr></thead>
          <tbody>${journals.results.map(journalRow).join("")}</tbody>
        </table>
      </div>`;
  }

  function renderJournals() {
    return `
      ${sectionHead("Section 05", "Journal finder", "Live data on more than 200,000 journals from OpenAlex. Quartiles (Q1–Q4) depend on the subject category, so open “Quartile” to see the journal on SCImago.")}
      <form class="sch-j-form" data-sch-journal-form>
        <input type="search" name="q" placeholder="Journal name or ISSN, e.g. American Economic Review" value="${esc(journals.q)}" aria-label="Journal name or ISSN" />
        <select name="sort" aria-label="Sort by">
          <option value="relevance" ${journals.sort === "relevance" ? "selected" : ""}>Best match</option>
          <option value="h" ${journals.sort === "h" ? "selected" : ""}>Highest h-index</option>
          <option value="cited" ${journals.sort === "cited" ? "selected" : ""}>Most cited (2 yr)</option>
        </select>
        <label class="sch-check"><input type="checkbox" name="oa" ${journals.oa ? "checked" : ""} /> Open access only</label>
        <button class="sch-btn is-primary" type="submit">Search</button>
      </form>
      <div class="sch-fields">${JOURNAL_FIELDS.map((f) => `<button type="button" data-sch-field="${esc(f)}">${esc(f)}</button>`).join("")}</div>
      <div data-sch-journal-results>${journalResults()}</div>
      <aside class="sch-note">
        <p class="sch-kicker">Before you submit</p>
        <p>A high rank is not the only test. Check the journal's scope, read a few recent articles, and confirm it is legitimate with ${ext("https://thinkchecksubmit.org", "Think. Check. Submit.")} and ${ext("https://doaj.org", "DOAJ")}. Data: ${ext("https://openalex.org", "OpenAlex")} (CC0) and ${ext("https://www.scimagojr.com", "SCImago Journal Rank")}.</p>
      </aside>`;
  }

  function renderArchive() {
    return `
      ${sectionHead("Section 06", "Student archive", "A home for preprints and course projects by students, read and reviewed in the open.")}
      <div class="sch-archive">
        <div class="sch-archive-status">
          <span class="sch-chip is-accent">Opening soon</span>
          <h3>Submissions are not open yet.</h3>
          <p>We're building the archive now. When it opens, any signed-in student can post work under the community guidelines.</p>
          <a class="sch-btn" href="/guidelines/">Read the community guidelines</a>
        </div>
        <ol class="sch-archive-list">
          ${ARCHIVE_FEATURES.map(([h, p]) => `<li><b>${esc(h)}</b><p>${esc(p)}</p></li>`).join("")}
        </ol>
      </div>`;
  }

  function renderGuidelines() {
    return `
      ${sectionHead("Section 07", "Community guidelines", "The rules for posting, citing and reviewing on Scholar. They apply to every submission and review.")}
      <ol class="sch-rules">
        ${GUIDELINES.map(([h, p]) => `<li><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join("")}
      </ol>
      <p class="sch-fine">Last updated ${new Date(2026, 11, 9).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. See also the site-wide <a href="/guidelines/">community guidelines</a>.</p>`;
  }

  function searchIndex() {
    const rows = [];
    RESOURCES.forEach((g) => g.items.forEach((i) => rows.push({ section: "resources", anchor: g.id, kind: g.title, title: i.name, text: i.note, url: i.url })));
    STACKS().forEach((f) => rows.push({ section: "stacks", anchor: f.id, kind: `Research stack · ${f.code}`, title: f.name, text: `${f.short} ${f.levels.map((l) => `${l.c.join(" ")} ${l.s}`).join(" ")}` }));
    return rows;
  }

  function renderSearch() {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = searchIndex().filter((r) => words.every((w) => `${r.title} ${r.kind} ${r.text}`.toLowerCase().includes(w)));
    return `
      ${sectionHead("Search", `${hits.length} result${hits.length === 1 ? "" : "s"} for “${esc(query)}”`, "")}
      ${hits.length ? `<ul class="sch-hits">${hits.map((h) => `
        <li>
          <span class="sch-kicker">${esc(h.kind)}</span>
          ${h.url ? ext(h.url, `${esc(h.title)}${arrow}`, "sch-hit-title") : `<a class="sch-hit-title" href="${pathOf(h.section)}" data-sch-go="${h.section}" ${h.anchor ? `data-sch-anchor="${h.anchor}"` : ""}>${esc(h.title)}</a>`}
          <p>${esc(h.text.length > 180 ? `${h.text.slice(0, 180)}…` : h.text)}</p>
        </li>`).join("")}</ul>` : `<p class="sch-j-state">Nothing matches. Looking for a journal? Try the <a href="/scholar/journals/" data-sch-go="journals">Journal finder</a>.</p>`}`;
  }

  const ICON = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`;
  const SIDE_ICONS = {
    stacks: ICON("M10 3l7 3.5-7 3.5-7-3.5zM3 10l7 3.5 7-3.5M3 13.5L10 17l7-3.5"),
    overview: ICON("M3.5 4.5h13v11h-13zM3.5 8h13M8 8v7.5"),
    resources: ICON("M4.5 3.5h8l3 3v10h-11zM12.5 3.5v3h3M7.5 10h5M7.5 13h5"),
    library: ICON("M5.5 3.5h9v13l-4.5-3.2-4.5 3.2z"),
    methods: ICON("M10 3.5a4.5 4.5 0 0 1 2.6 8.2V14h-5.2v-2.3A4.5 4.5 0 0 1 10 3.5zM8 16.5h4"),
    tutorials: ICON("M3.5 5c2.4-.8 4.6-.6 6.5.8 1.9-1.4 4.1-1.6 6.5-.8v10.5c-2.4-.8-4.6-.6-6.5.8-1.9-1.4-4.1-1.6-6.5-.8zM10 5.8v10.5"),
    journals: ICON("M8.5 3.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12.2 12.2l4.3 4.3"),
    archive: ICON("M3.5 4.5h13v3.5h-13zM4.5 8v7.5h11V8M8 11h4"),
    guidelines: ICON("M10 3l6 2.5v4c0 3.6-2.5 6.3-6 7.5-3.5-1.2-6-3.9-6-7.5v-4zM7.5 10l1.8 1.8 3.4-3.6"),
  };
  const COUNTS = {
    stacks: (window.ScholarStacks || []).length,
    resources: RESOURCES.reduce((n, g) => n + g.items.length, 0),
    methods: METHODS.length,
    tutorials: TUTORIALS.length,
    guidelines: GUIDELINES.length,
    get library() { return lib.papers.length + lib.fields.length || ""; },
  };

  function pageAnchors() {
    if (current === "stacks") return STACKS().map((f) => [f.id, f.name, AREA_NAMES[areaIdx(f)]]);
    if (current === "resources") return RESOURCES.map((g) => [g.id, g.title]);
    if (current === "methods") return METHODS.map((m) => [m.id, m.name]);
    if (current === "tutorials") return TUTORIALS.map((t) => [t.id, t.title]);
    return [];
  }

  /* Two modes: Explore (learn a field) and Publish (share and place your work). */
  const MODE_SECTIONS = { stacks: "explore", resources: "explore", library: "explore", journals: "publish", archive: "publish" };
  const modeOf = (id) => MODE_SECTIONS[id] || "explore";
  const MODES = [
    ["explore", "Explore", "Fields & tools", "stacks", '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg>'],
    ["publish", "Publish", "Preprints & journals", "archive", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4 M7.5 8.5 12 4l4.5 4.5 M5 14v5h14v-5"/></svg>'],
  ];

  function sideMarkup() {
    const anchors = query ? [] : pageAnchors();
    return `
      <label class="sch-side-search">
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.6 3.6"/></svg>
        <input type="search" data-sch-search placeholder="Search Scholar" value="${esc(query)}" aria-label="Search Scholar" />
      </label>
      <div class="sch-modes" role="tablist" aria-label="Scholar">
        ${MODES.map(([id, label, sub, first, icon]) => `
          <a class="sch-mode is-${id}${modeOf(current) === id ? " is-active" : ""}" href="${pathOf(first)}" data-sch-go="${first}" role="tab" aria-selected="${modeOf(current) === id}">
            <span class="sch-mode-ico">${icon}</span><b>${label}</b><small>${sub}</small>
          </a>`).join("")}
      </div>
      ${SECTIONS.filter((sec) => modeOf(sec.id) === modeOf(current)).map((sec) => `
        <a class="sch-side-item${!query && sec.id === current ? " is-active" : ""}" href="${pathOf(sec.id)}" data-sch-go="${sec.id}" ${!query && sec.id === current ? 'aria-current="page"' : ""}>
          <span>${SIDE_ICONS[sec.id]}${esc(sec.label)}</span>
          ${COUNTS[sec.id] ? `<small>${COUNTS[sec.id]}</small>` : sec.id === "archive" ? '<small class="is-soon">Soon</small>' : ""}
        </a>`).join("")}
      ${anchors.length ? `<p class="sch-side-heading">On this page</p>
        <div class="sch-side-toc">${anchors.map(([id, label, group], i) => `${group && group !== anchors[i - 1]?.[2] ? `<span class="sch-side-group">${esc(group)}</span>` : ""}<a href="${pathOf(current)}" data-sch-go="${current}" data-sch-anchor="${id}"${current === "stacks" && id === stackField ? ' class="is-active"' : ""}>${esc(label)}</a>`).join("")}</div>` : ""}
      ${modeOf(current) === "explore" ? sideExtras() : ""}`;
  }

  /* Sidebar extras: jump to an area on the globe, and pick up where you left off. */
  const RECENT_KEY = "sch-recent";
  const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch { return []; } };
  function pushRecent(item) {
    const key = item.f ? `f:${item.f}` : `t:${item.m}:${item.t}`;
    const list = [item, ...readRecent().filter((x) => (x.f ? `f:${x.f}` : `t:${x.m}:${x.t}`) !== key)].slice(0, 5);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch {}
  }
  function sideExtras() {
    if (!MAP) MAP = mapModel();
    const count = (a) => a.children.reduce((k, g) => k + g.children.length, 0);
    let activeArea = null;
    const focusNode = MAP.byId[stackTopic?.m || netDrill || (stackField && MAP.nodes.find((x) => x.field?.id === stackField)?.id)];
    for (let p = focusNode; p; p = p.parent) if (p.kind === "area") activeArea = p.id;
    const recent = readRecent();
    return `
      <p class="sch-side-label">Areas</p>
      <div class="sch-side-areas">${MAP.areas.map((a) => `<button type="button" data-sch-drill="${a.id}" style="--c:${a.color}"${a.id === activeArea ? ' class="is-on"' : ""}><i></i><span>${esc(a.name)}</span><small>${count(a)}</small></button>`).join("")}</div>
      ${recent.length ? `<p class="sch-side-label">Recent</p>
      <div class="sch-side-recent">${recent.map((r) => r.f
        ? `<button type="button" data-sch-stack="${esc(r.f)}" style="--c:${r.c}"><i></i><span>${esc(r.name)}</span><small>Roadmap</small></button>`
        : `<button type="button" data-sch-topic="${esc(r.t)}" data-m="${esc(r.m)}" style="--c:${r.c}"><i></i><span>${esc(r.name)}</span><small>Papers</small></button>`).join("")}</div>` : ""}`;
  }

  function paintSide() {
    const side = host?.querySelector("[data-sch-side]");
    if (!side) return;
    const focused = document.activeElement?.matches?.("[data-sch-side] [data-sch-search]");
    const caret = focused ? document.activeElement.selectionStart : null;
    side.innerHTML = sideMarkup();
    if (focused) {
      const input = side.querySelector("[data-sch-search]");
      input.focus();
      try { input.setSelectionRange(caret, caret); } catch {}
    }
  }

  const RENDER = { overview: renderOverview, library: renderLibrary, stacks: renderStacks, resources: renderResources, methods: renderMethods, tutorials: renderTutorials, journals: renderJournals, archive: renderArchive, guidelines: renderGuidelines };

  function renderBody() {
    if (!host) return;
    const body = host.querySelector("[data-sch-body]");
    body.innerHTML = query ? renderSearch() : RENDER[current]();
    body.dataset.section = query ? "search" : current;
    host.querySelectorAll(".sch-tabs [data-sch-go]").forEach((a) => {
      if (!query && a.dataset.schGo === current) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    paintSide();
    host.querySelectorAll("[data-sch-search]").forEach((input) => { if (input !== document.activeElement) input.value = query; });
    if (current === "library") loadLibrary();
    if (current === "stacks") { loadTopicPapers(); syncStackUrl(); startGlobe(host.querySelector(".sch-net.is-globe")); const on = host.querySelector(".sch-topic > .sch-topic-chips .is-on"); if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.clientWidth / 2 + on.offsetWidth / 2; }
  }

  function render() {
    host.innerHTML = `<div class="sch-layout">
      <aside class="sch-side" data-sch-side aria-label="Scholar sidebar"></aside>
      <div class="sch-page">${masthead()}<main class="sch-body" data-sch-body></main>
      <footer class="sch-foot"><span>Antivergil Scholar</span><span>Resources are chosen by the editors; links go to the original sources.</span></footer></div>
    </div>`;
    renderBody();
  }

  function scroller() {
    const page = host?.querySelector(".sch-page");
    if (page && getComputedStyle(page).overflowY === "auto") return page;
    return host?.closest("main") || document.scrollingElement;
  }

  function go(id, anchor) {
    if (id === "stacks" && STACKS().some((f) => f.id === anchor)) { stackField = anchor; anchor = "stack-detail"; }
    else if (id === "stacks" && !anchor) { stackField = null; netDrill = null; stackTopic = null; }
    query = "";
    host.querySelectorAll("[data-sch-search]").forEach((input) => { input.value = ""; });
    current = sectionOf(id).id;
    renderBody();
    const url = pathOf(current);
    if (location.pathname !== url) history.replaceState(history.state, "", url);
    document.title = title();
    const target = anchor && host.querySelector(`#sch-${CSS.escape(anchor)}`);
    if (target) {
      if (target.tagName === "DETAILS") target.open = true;
      requestAnimationFrame(() => target.scrollIntoView({ behavior: "smooth", block: "start" }));
      target.classList.add("is-flash");
      setTimeout(() => target.classList.remove("is-flash"), 1600);
    } else {
      const s = scroller();
      const top = host.getBoundingClientRect().top + (s === document.scrollingElement ? window.scrollY : s.scrollTop - s.getBoundingClientRect().top);
      if (s.scrollTop > top) s.scrollTo({ top: Math.max(0, top - 8), behavior: "smooth" });
    }
  }

  async function searchJournals() {
    const seq = ++journals.seq;
    const q = journals.q.trim();
    if (!q) { journals.results = null; journals.error = ""; paintJournals(); return; }
    journals.loading = true; journals.error = ""; paintJournals();
    const issn = /^\d{4}-?\d{3}[\dxX]$/.test(q) ? q.replace(/^(\d{4})-?/, "$1-").toUpperCase() : "";
    const filters = ["type:journal"];
    if (issn) filters.push(`issn:${issn}`);
    if (journals.oa) filters.push("is_oa:true");
    const params = new URLSearchParams({ filter: filters.join(","), "per-page": "20", select: "id,display_name,issn_l,issn,host_organization_name,works_count,summary_stats,is_oa,is_in_doaj,homepage_url,apc_usd,topics" });
    if (!issn) params.set("search", q);
    if (journals.sort === "h") params.set("sort", "summary_stats.h_index:desc");
    if (journals.sort === "cited") params.set("sort", "summary_stats.2yr_mean_citedness:desc");
    try {
      const data = await scholarApi("sources", params.toString());
      if (seq !== journals.seq) return;
      journals.results = data.results || [];
      journals.total = data.meta?.count ?? journals.results.length;
    } catch (e) {
      if (seq !== journals.seq) return;
      journals.error = e?.limit ? "The journal index is busy right now. Try again later." : "The journal index didn't answer. Check your connection and try again.";
      journals.results = null;
    }
    journals.loading = false;
    paintJournals();
  }

  function paintJournals() {
    const box = host?.querySelector("[data-sch-journal-results]");
    if (box) box.innerHTML = journalResults();
  }

  function bind() {
    // A logo that fails to load shows the tool's initial instead.
    host.addEventListener("error", (event) => {
      const box = event.target?.tagName === "IMG" && event.target.closest(".sch-logo");
      if (box) { box.classList.add("is-fallback"); event.target.remove(); }
    }, true);
    const nodeAt = (t) => t?.closest?.("[data-node]");
    host.addEventListener("pointerover", (event) => { const n = nodeAt(event.target); if (n) netFocus(n.closest("[data-sch-net]"), n.dataset.node); });
    host.addEventListener("pointerout", (event) => { const n = nodeAt(event.target); if (n && !nodeAt(event.relatedTarget)) netFocus(n.closest("[data-sch-net]"), null); });
    host.addEventListener("focusin", (event) => { const n = nodeAt(event.target); if (n) netFocus(n.closest("[data-sch-net]"), n.dataset.node); });
    host.addEventListener("keydown", (event) => { const n = nodeAt(event.target); if (n && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); netDrill = n.dataset.node; renderBody(); }
      if (event.key === "Escape" && netDrill && !event.target.matches("input")) { const p = MAP?.byId[netDrill]?.parent; netDrill = p ? p.id : null; renderBody(); } });
    host.addEventListener("click", (event) => {
      if (event.target.closest("[data-sch-net-home]")) { stackField = null; stackTopic = null; renderBody(); paintSide(); return; }
      const drill = event.target.closest("[data-sch-drill]");
      if (drill && !event.target.closest(".sch-net-open")) { if (current !== "stacks") go("stacks"); netDrill = drill.dataset.schDrill || null; stackTopic = null; stackField = null; renderBody(); return; }
      const topic = event.target.closest("[data-sch-topic]");
      if (topic) { event.preventDefault(); if (current !== "stacks") go("stacks"); stackTopic = { m: topic.dataset.m, t: topic.dataset.schTopic }; stackField = null; renderBody(); scroller()?.scrollTo?.({ top: 0 }); return; }
      if (handleResearchClick(event)) return;
      const courseOpen = event.target.closest("[data-sch-course-open]");
      if (courseOpen) { window.AntivergilCourseActions?.open(courseOpen.dataset.schCourseOpen); return; }
      const courseAdd = event.target.closest("[data-sch-course-add]");
      if (courseAdd) {
        const code = courseAdd.dataset.schCourseAdd;
        courseAdd.disabled = true;
        Promise.resolve(window.AntivergilCourseActions?.add(code)).then(() => {
          courseAdd.classList.add("is-added"); courseAdd.textContent = "✓"; courseAdd.title = "In your schedule";
          courseAdd.setAttribute("aria-label", "In your schedule");
        }).catch((err) => { courseAdd.disabled = false; courseAdd.title = String(err?.message || err); });
        return;
      }
      const stackTabBtn = event.target.closest("[data-sch-stack-tab]");
      if (stackTabBtn) { stackTab = stackTabBtn.dataset.schStackTab; renderBody(); return; }
      const stack = event.target.closest("[data-sch-stack]");
      if (stack) { pickStack(stack.dataset.schStack); return; }
      const field = event.target.closest("[data-sch-field]");
      if (field) {
        journals.q = field.dataset.schField;
        const input = host.querySelector("[data-sch-journal-form] [name=q]");
        if (input) input.value = journals.q;
        searchJournals();
        return;
      }
      const link = event.target.closest("[data-sch-go]");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
      event.preventDefault();
      go(link.dataset.schGo, link.dataset.schAnchor);
    });
    /* On the globe, the sidebar search suggests fields; picking one turns the globe to it. */
    const globeMode = () => current === "stacks" && !query && !stackField && !stackTopic && !netDrill && host.querySelector(".sch-net.is-globe");
    let sug = { items: [], i: 0, input: null };
    const sugBox = () => host.querySelector(".sch-suggest") || host.appendChild(Object.assign(document.createElement("div"), { className: "sch-suggest", role: "listbox" }));
    const closeSug = () => { host.querySelector(".sch-suggest")?.remove(); sug = { items: [], i: 0, input: null }; };
    function showSug(input) {
      if (!MAP) MAP = mapModel();
      const q = norm(input.value);
      if (!q) return closeSug();
      const rank = (name) => { const n = norm(name); return n.startsWith(q) ? 0 : n.split(" ").some((w) => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : -1; };
      const kinds = { area: "Area", group: "Discipline", major: "Field" };
      const items = [];
      for (const n of MAP.nodes) { const r = rank(n.name); if (r >= 0) items.push({ id: n.id, name: n.name, meta: n.kind === "major" ? n.parent.name : kinds[n.kind], color: n.color, r: r + (n.kind === "major" ? 0 : 0.1) }); }
      for (const m in MAP_SUBS) for (const t of MAP_SUBS[m]) { const r = rank(t); const n = MAP.byId[m]; if (r >= 0 && n) items.push({ id: m, sub: t, name: t, meta: "Sub-field · " + n.name, color: n.color, r: r + 0.5 }); }
      items.sort((a, b) => a.r - b.r || a.name.localeCompare(b.name));
      sug = { items: items.slice(0, 8), i: 0, input };
      const box = sugBox(), rect = input.closest("label").getBoundingClientRect();
      Object.assign(box.style, { left: rect.left + "px", top: rect.bottom + 6 + "px", width: Math.max(rect.width, 280) + "px" });
      box.innerHTML = sug.items.length
        ? sug.items.map((it, k) => `<button type="button" role="option" data-sug="${k}" class="${k === sug.i ? "is-on" : ""}" style="--c:${it.color}"><i></i><span><b>${esc(it.name)}</b><small>${esc(it.meta)}</small></span></button>`).join("")
        : `<p>No field matches. Press Enter to search everything.</p>`;
    }
    function pickSug(k) {
      const it = sug.items[k]; if (!it) return;
      const input = sug.input; closeSug();
      if (input) { input.value = it.name; input.blur(); }
      const net = host.querySelector(".sch-net.is-globe"); if (!net) return;
      netPinned = it.id; net._goto?.(it.id); netFocus(net, it.id);
    }
    host.addEventListener("pointerdown", (event) => { const b = event.target.closest("[data-sug]"); if (b) { event.preventDefault(); pickSug(+b.dataset.sug); } });
    host.addEventListener("focusout", (event) => { if (event.target.matches?.("[data-sch-search]")) setTimeout(() => { if (!host.querySelector("[data-sch-search]:focus")) closeSug(); }, 120); });
    host.addEventListener("keydown", (event) => {
      if (!sug.input || event.target !== sug.input) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); const n = sug.items.length; if (!n) return; sug.i = (sug.i + (event.key === "ArrowDown" ? 1 : n - 1)) % n; host.querySelectorAll(".sch-suggest [data-sug]").forEach((b, k) => b.classList.toggle("is-on", k === sug.i)); }
      else if (event.key === "Enter") { event.preventDefault(); event.stopImmediatePropagation(); if (sug.items.length) pickSug(sug.i); else { query = event.target.value.trim(); closeSug(); renderBody(); } }
      else if (event.key === "Escape") { event.stopImmediatePropagation(); event.target.value = ""; closeSug(); }
    }, true);
    host.addEventListener("input", (event) => {
      if (!event.target.matches("[data-sch-search]")) return;
      if (globeMode() && event.target.closest("[data-sch-side]")) { showSug(event.target); return; }
      closeSug();
      query = event.target.value.trim();
      renderBody();
    });
    host.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && event.target.matches("[data-sch-search]")) { event.target.value = ""; query = ""; renderBody(); }
    });
    host.addEventListener("submit", (event) => {
      const form = event.target.closest("[data-sch-journal-form]");
      if (!form) return;
      event.preventDefault();
      journals.q = form.q.value;
      journals.sort = form.sort.value;
      journals.oa = form.oa.checked;
      searchJournals();
    });
    host.addEventListener("change", (event) => {
      const form = event.target.closest("[data-sch-journal-form]");
      if (!form || !event.target.matches("[name=sort], [name=oa]")) return;
      journals.sort = form.sort.value;
      journals.oa = form.oa.checked;
      if (journals.q.trim()) searchJournals();
    });
  }

  function title() {
    return current === "overview" ? "Antivergil · Scholar" : `${sectionOf(current).label} · Antivergil Scholar`;
  }

  function mount(element) {
    if (!element) return;
    const fromUrl = sectionFromPath(location.pathname);
    if (fromUrl) current = fromUrl;
    if (current === "stacks" && location.search) readStackUrl();
    if (host !== element) {
      host = element;
      bind();
      render();
    } else {
      renderBody();
    }
    document.title = title();
  }

  /* ===== Antivergil AI: every Scholar feature as a tool ===== */
  const norm = (s) => String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
  function findNode(q, kinds = ["major", "group", "area"]) {
    if (!MAP) MAP = mapModel();
    const n = norm(q);
    if (!n) return null;
    const pool = MAP.nodes.filter((x) => kinds.includes(x.kind));
    const keys = (x) => [x.id, x.name, x.field?.id, x.field?.name, x.field?.code].filter(Boolean).map(norm);
    return pool.find((x) => keys(x).includes(n))
      || pool.find((x) => keys(x).some((k) => k.startsWith(n)))
      || pool.find((x) => keys(x).some((k) => k.includes(n) || n.includes(k) && k.length > 3))
      || null;
  }
  const mustNode = (q, kinds) => { const n = findNode(q, kinds); if (!n) throw new Error(`No Scholar field matches “${q}”. Call scholar_list_fields to see the options.`); return n; };
  const rootOf = (n) => { let p = n; while (p.parent) p = p.parent; return p; };
  const bandOf = (n) => { const a = rootOf(n).name; return /Social/.test(a) ? "social" : /Humanities|Arts/.test(a) ? "hum" : "stem"; };
  const relatedOf = (n) => MAP.links.filter(([a, b]) => a === n || b === n).map(([a, b]) => (a === n ? b : a));
  const pageUrl = (p) => location.origin + p;
  function showScholar() {
    if (document.body.dataset.view !== "scholar") document.querySelector('[data-view="scholar"]')?.click();
    if (host && document.body.dataset.view === "scholar") return true;
    return Boolean(host);
  }
  function openStacks(apply) {
    showScholar();
    if (current !== "stacks") { current = "stacks"; query = ""; }
    stackField = null; stackTopic = null; netDrill = null;
    apply();
    renderBody();
    document.title = title();
    scroller()?.scrollTo({ top: 0, behavior: "smooth" });
    return pageUrl(location.pathname + location.search);
  }
  function venueLabel(w, band) {
    const html = venueBadge(w, band);
    return html.replace(/<[^>]+>/g, "") || (w.type || "");
  }
  const paperJson = (w, band) => ({
    title: w.display_name,
    type: venueLabel(w, band),
    venue: w.primary_location?.source?.display_name || "",
    authors: (w.authorships || []).slice(0, 4).map((a) => a.author?.display_name).filter(Boolean),
    date: w.publication_date || String(w.publication_year || ""),
    citations: w.cited_by_count || 0,
    url: w.doi || w.primary_location?.landing_page_url || w.id,
    pdf: w.open_access?.oa_url || null,
  });

  const scholarTools = {};
  function registerScholarAI() {
    const ai = window.AntivergilAI;
    if (!ai?.registerTool || registerScholarAI.done) return;
    registerScholarAI.done = true;
    const reg = (name, description, properties, required, handler) =>
      (scholarTools[name] = handler, ai.registerTool(name, { description, input: { type: "object", properties, ...(required.length ? { required } : {}) } }, async (args = {}) => {
        const out = await handler(args);
        return typeof out === "string" ? out : JSON.stringify(out);
      }));
    const F = { type: "string", maxLength: 80, description: "Field, discipline or area: a name like “Robotics”, an id like “llm”, or a code like F12." };

    reg("scholar_open", "Open a Scholar section: the research map (stacks), the Resources list, the Journal finder, or the Student archive.",
      { section: { type: "string", enum: ["stacks", "resources", "journals", "archive"] } }, ["section"], ({ section }) => {
        showScholar();
        if (section === "stacks") return { opened: openStacks(() => {}) };
        go(section);
        return { opened: pageUrl(pathOf(current)) };
      });

    reg("scholar_list_fields", "List Scholar's research map: 6 areas, their disciplines and 76 majors, with each major's id, sub-fields and whether it has a full roadmap. Pass area to narrow it.",
      { area: { type: "string", maxLength: 60 } }, [], ({ area }) => {
        if (!MAP) MAP = mapModel();
        const areas = area ? [mustNode(area, ["area"])] : MAP.areas;
        return areas.map((a) => ({ area: a.name, id: a.id, disciplines: a.children.map((g) => ({ name: g.name, id: g.id,
          majors: g.children.map((m) => ({ name: m.name, id: m.id, roadmap: Boolean(m.field), subfields: MAP_SUBS[m.id] || [] })) })) }));
      });

    reg("scholar_open_field", "Open a field on the research map: an area or discipline drills into the globe; a major opens its four-level roadmap page.",
      { field: F }, ["field"], ({ field }) => {
        const n = mustNode(field);
        const url = openStacks(() => { if (n.kind === "major" && n.field) stackField = n.field.id; else netDrill = n.id; });
        return { opened: n.name, kind: n.kind, url };
      });

    reg("scholar_read_roadmap", "Read a major's research roadmap: why it matters, then four levels (L1 Foundations, L2 Core, L3 Graduate, L4 Frontier) with concepts, tool stack, readings with links, courses and open questions.",
      { field: F, level: { type: "number", minimum: 1, maximum: 4, description: "Only this level." } }, ["field"], ({ field, level }) => {
        const n = mustNode(field, ["major"]);
        const f = n.field || STACKS().find((x) => norm(x.name) === norm(n.name));
        if (!f) throw new Error(`${n.name} has no roadmap yet.`);
        const names = ["L1 Foundations", "L2 Core", "L3 Graduate", "L4 Frontier"];
        const ref = (r) => !r ? null : /^arxiv:/.test(r) ? `https://arxiv.org/abs/${r.slice(6)}` : /^doi:/.test(r) ? `https://doi.org/${r.slice(4)}` : r;
        return { field: f.name, code: f.code, area: rootOf(n).name, summary: f.short, why: f.why, url: pageUrl(`${pathOf("stacks")}?f=${f.id}`),
          levels: f.levels.map((l, i) => ({ level: names[i], concepts: l.c, stack: l.s,
            readings: (l.r || []).map(([t, by, r]) => ({ title: t, by, link: ref(r) || scholarUrl(t) })),
            courses: (l.k || []).map(([t, u]) => ({ title: t, link: u || null })), open_questions: l.o || [] }))
            .filter((_, i) => !level || i === level - 1) };
      });

    reg("scholar_related_fields", "Fields connected to a major, discipline or area on the map, including cross-department links, plus its sub-fields.",
      { field: F }, ["field"], ({ field }) => {
        const n = mustNode(field);
        const rel = n.kind === "major" ? relatedOf(n) : [...new Set(n.children.flatMap((c) => c.children || [c]).flatMap(relatedOf))].filter((x) => rootOf(x) !== rootOf(n) || n.kind === "group");
        return { field: n.name, kind: n.kind, area: rootOf(n).name, subfields: MAP_SUBS[n.id] || [],
          children: (n.children || []).map((c) => c.name), related: rel.slice(0, 30).map((x) => ({ name: x.name, id: x.id, area: rootOf(x).name })) };
      });

    reg("scholar_search_papers", "Search real papers for a field or sub-field from OpenAlex. sort “cited” gives the most-cited work; “latest” gives the newest from established journals and preprint servers (last 2–4 months). Each paper is labelled Preprint, Conference, or Journal with an estimated quartile.",
      { field: { ...F, description: "Major to search within (optional if query is given)." }, subfield: { type: "string", maxLength: 80 }, query: { type: "string", maxLength: 160, description: "Free-text topic instead of a field." }, sort: { type: "string", enum: ["cited", "latest"] } }, [],
      async ({ field, subfield, query: q, sort = "cited" }) => {
        let n = field ? mustNode(field) : null, text = q || "";
        if (n && !text) text = subfield ? `${subfield.replace(/&/g, " ")} ${n.name.replace(/&/g, " ")}` : n.name;
        if (!text) throw new Error("Give a field or a query.");
        const band = n ? bandOf(n) : "stem";
        const list = await fetchPapers(sort === "latest" ? "new" : "key", text);
        return { query: text, sort, note: "Quartiles are estimates from OpenAlex citedness, not official JCR/SJR.", papers: list.map((w) => paperJson(w, band)) };
      });

    reg("scholar_open_papers", "Open the paper page for a major, optionally on one sub-field, showing Most cited and Latest side by side.",
      { field: F, subfield: { type: "string", maxLength: 80 } }, ["field"], ({ field, subfield }) => {
        const n = mustNode(field, ["major"]);
        const subs = MAP_SUBS[n.id] || [];
        const t = subfield ? subs.find((s) => norm(s) === norm(subfield)) || subs.find((s) => norm(s).includes(norm(subfield))) : null;
        if (subfield && !t) throw new Error(`${n.name} has no sub-field like “${subfield}”. Options: ${subs.join(", ")}`);
        const url = openStacks(() => { stackTopic = { m: n.id, t: t || n.name }; });
        return { opened: t ? `${t} in ${n.name}` : `${n.name} papers`, url };
      });

    reg("scholar_list_resources", "List Scholar's curated research tools (search engines, AI assistants, preprint servers, reference managers, writing, data, figures, publishing, funding, Columbia support) with links. Filter by group or keyword.",
      { group: { type: "string", maxLength: 60 }, query: { type: "string", maxLength: 80 } }, [], ({ group, query: q }) => {
        const g = norm(group), k = norm(q);
        return RESOURCES.filter((x) => !g || norm(x.title).includes(g) || x.id === g).map((x) => ({ group: x.title, id: x.id,
          tools: x.items.filter((i) => !k || norm(`${i.name} ${i.note} ${i.tag || ""}`).includes(k)).map((i) => ({ name: i.name, url: i.url, what: i.note, ...(i.tag ? { access: i.tag } : {}) })) }))
          .filter((x) => x.tools.length);
      });

    reg("scholar_open_resources", "Open the Resources page, scrolled to one group.",
      { group: { type: "string", maxLength: 60 } }, [], ({ group }) => {
        const g = group && RESOURCES.find((x) => norm(x.title).includes(norm(group)) || x.id === norm(group));
        showScholar(); go("resources", g?.id);
        return { opened: g ? g.title : "Resources" };
      });

    reg("scholar_find_journals", "Look up journals in OpenAlex by name, ISSN or topic, with h-index, two-year citedness (impact-factor-like), works, open-access status and APC. Also shows the results in the Journal finder.",
      { query: { type: "string", maxLength: 120 }, sort: { type: "string", enum: ["relevance", "h", "cited"] }, open_access: { type: "boolean" } }, ["query"],
      async ({ query: q, sort = "relevance", open_access = false }) => {
        showScholar(); go("journals");
        Object.assign(journals, { q: String(q), sort, oa: Boolean(open_access) });
        const form = host?.querySelector("[data-sch-journal-form]");
        if (form) { form.q.value = journals.q; form.sort.value = sort; form.oa.checked = journals.oa; }
        await searchJournals();
        if (journals.error) throw new Error(journals.error);
        return { query: q, total: journals.total, note: "Check quartiles on SCImago; 2-yr citedness is not the official impact factor.",
          journals: (journals.results || []).slice(0, 12).map((j) => ({ name: j.display_name, publisher: j.host_organization_name || "", issn: j.issn_l || "",
            h_index: j.summary_stats?.h_index, two_year_citedness: Math.round((j.summary_stats?.["2yr_mean_citedness"] || 0) * 100) / 100,
            works: j.works_count, open_access: j.is_in_doaj ? "DOAJ" : j.is_oa ? "yes" : "no", apc_usd: j.apc_usd || null, homepage: j.homepage_url || null,
            quartile_lookup: `https://www.scimagojr.com/journalsearch.php?q=${encodeURIComponent((j.issn_l || j.display_name).replace("-", ""))}` })) };
      });

    reg("scholar_search", "Search everything in Scholar (fields, roadmap concepts and tools, resources) and return the matches.",
      { query: { type: "string", maxLength: 120 } }, ["query"], ({ query: q }) => {
        const words = norm(q).split(" ").filter(Boolean);
        const hits = searchIndex().filter((r) => { const t = norm(`${r.title} ${r.kind} ${r.text}`); return words.every((w) => t.includes(w)); });
        return { query: q, count: hits.length, results: hits.slice(0, 20).map((r) => ({ title: r.title, kind: r.kind, ...(r.url ? { url: r.url } : { field_id: r.anchor }) })) };
      });

    reg("scholar_read_view", "Read what Scholar is showing right now: section, field, sub-field and URL, plus recently viewed pages.",
      {}, [], () => {
        const n = MAP?.byId[stackTopic?.m || netDrill];
        return { section: current, open_on_screen: document.body.dataset.view === "scholar",
          roadmap: stackField ? STACKS().find((f) => f.id === stackField)?.name : null,
          papers: stackTopic ? { field: n?.name, subfield: stackTopic.t === n?.name ? null : stackTopic.t } : null,
          map_node: !stackTopic && n ? n.name : null, journal_query: current === "journals" ? journals.q : null,
          url: pageUrl(location.pathname + location.search), recent: readRecent().map((r) => r.name) };
      });
  }
  if (window.AntivergilAI) registerScholarAI();
  else document.addEventListener("antivergil-ai-ready", registerScholarAI, { once: true });

  /* ===== The orb's tantrum on Scholar =====
     Pull the orb until it's angry and let go. What it does depends on the view:
     - the globe: every dot, line and label drops to the floor and piles up in a tangle;
     - paper lists: "Reviewer 2" stamps rejections on the papers, strikes words in the titles and
       scribbles notes, and the citation counts spin and land on silly numbers;
     - a roadmap: everything on the ladder crumbles to the bottom of its column.
     Soothing the orb, leaving the view, or a minute and a half puts it all back.
     Returns false when none of these is on screen, so the orb falls back to its ordinary grumble. */
  const R2_STAMPS = ["REJECTED", "MAJOR REVISIONS", "DESK REJECT", "RESUBMIT", "REVIEWER 2: NO"];
  const R2_NOTES = ["citation needed", "unclear", "so what?", "overclaimed", "[sic]", "weak", "who says?"];
  const R2_CITES = ["0 cited", "404 cited", "−3 cited", "1 cited (self)", "NaN cited"];
  const tantrum = { on: false, undo: [], safety: 0, watch: 0, body: null };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function reviewerTwo(papers) {
    papers.forEach((li, i) => {
      const title = li.querySelector(".sch-paper-t");
      const stamp = document.createElement("span");
      stamp.className = "sch-r2-stamp";
      stamp.textContent = pick(R2_STAMPS);
      stamp.style.setProperty("--r", (Math.random() * 22 - 14).toFixed(1) + "deg");
      stamp.style.setProperty("--d", i * 140 + "ms");
      li.classList.add("is-r2");
      li.appendChild(stamp);
      tantrum.undo.push(() => {
        if (calm() || !stamp.animate) { stamp.remove(); li.classList.remove("is-r2"); return; }
        stamp.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-14px) rotate(var(--r)) scale(1.2)" }], { duration: 380, easing: "ease-in", fill: "forwards" })
          .finished.then(() => { stamp.remove(); li.classList.remove("is-r2"); }, () => stamp.remove());
      });
      if (title) {
        const html = title.innerHTML;
        const words = title.textContent.split(/(\s+)/);
        const idx = words.map((w, k) => (w.trim().length > 3 ? k : -1)).filter((k) => k >= 0);
        if (idx.length) {
          const k = pick(idx);
          const escHtml = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
          title.innerHTML = words.map((w, j) => j === k ? '<s class="sch-r2-strike">' + escHtml(w) + '</s><i class="sch-r2-note">' + pick(R2_NOTES) + "</i>" : escHtml(w)).join("");
          title.style.setProperty("--d", i * 140 + 260 + "ms");
          tantrum.undo.push(() => { title.innerHTML = html; });
        }
      }
      const cite = [...li.querySelectorAll(".sch-paper-f span")].find((x) => / cited$/.test(x.textContent));
      if (cite) {
        const text = cite.textContent, land = pick(R2_CITES);
        let n = 0;
        const roll = setInterval(() => {
          cite.textContent = ++n > 14 || calm() ? land : Math.floor(Math.random() * 99999).toLocaleString() + " cited";
          if (n > 14 || calm()) { clearInterval(roll); cite.classList.add("is-r2-cite"); }
        }, 70);
        tantrum.undo.push(() => { clearInterval(roll); cite.textContent = text; cite.classList.remove("is-r2-cite"); });
      }
    });
  }

  function crumbleLadder(ladder) {
    for (const rung of ladder.querySelectorAll(".sch-rung")) {
      const floor = rung.getBoundingClientRect().bottom - 10;
      const parts = [...rung.querySelectorAll(":scope > header, .sch-block-label, .sch-block li, .sch-stack-chips > *")]
        .filter((el) => el.offsetParent && !el.closest(".sch-block li li"));
      // Pile from the bottom up: the lowest pieces land first and the rest stack on top of them.
      parts.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
      let pile = 0;
      parts.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const dy = Math.max(0, floor - pile - r.bottom);
        pile += Math.min(r.height, 30) * 0.95;
        const rot = (Math.random() * 34 - 17).toFixed(1), dx = (Math.random() * 24 - 12).toFixed(0);
        const to = "translate(" + dx + "px, " + dy.toFixed(0) + "px) rotate(" + rot + "deg)";
        el.classList.add("sch-crumble");
        if (calm() || !el.animate) { el.style.transform = to; }
        else {
          el.animate([
            { transform: "none" },
            { transform: to, offset: 0.62, easing: "cubic-bezier(.5,0,1,.6)" },
            { transform: "translate(" + dx + "px, " + (dy - Math.min(28, dy * 0.12)).toFixed(0) + "px) rotate(" + (rot * 0.8).toFixed(1) + "deg)", offset: 0.8 },
            { transform: to },
          ], { duration: 900, delay: 60 + (parts.length - i) * 22 + Math.random() * 120, easing: "linear", fill: "forwards" });
        }
        tantrum.undo.push(() => {
          el.getAnimations?.().forEach((a) => a.cancel());
          if (calm() || !el.animate) { el.style.transform = ""; el.classList.remove("sch-crumble"); return; }
          el.style.transform = "";
          el.animate([{ transform: to }, { transform: "none" }], { duration: 750, delay: Math.random() * 260, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" })
            .finished.then(() => el.classList.remove("sch-crumble"), () => el.classList.remove("sch-crumble"));
        });
      });
    }
  }

  // The sub-field map (an SVG network): nodes and lines drop to the bottom of the map.
  // CSS transforms on SVG children are in the SVG's own units, so screen distances are scaled back.
  function dropDrill(net) {
    const svg = net.querySelector("svg.sch-net-svg");
    const vb = svg?.viewBox?.baseVal;
    const box = svg?.getBoundingClientRect();
    if (!vb?.height || !box?.height) return false;
    const k = box.height / vb.height, floor = Math.min(box.bottom, net.getBoundingClientRect().bottom) - 18;
    const items = [...net.querySelectorAll(".sch-node > *, .sch-edge, .sch-dnode > *, .sch-dedge, .sch-dcore > *")].filter((el) => { const r = el.getBoundingClientRect(); return r.width || r.height; });
    if (!items.length) return false;
    net.classList.add("is-orb-prank");
    tantrum.undo.push(() => net.classList.remove("is-orb-prank"));
    items.forEach((el) => {
      const r = el.getBoundingClientRect();
      const dy = Math.max(0, floor - r.bottom - Math.random() * Math.random() * 110) / k;
      const dx = (Math.random() * 40 - 20) / k, rot = (Math.random() * 60 - 30).toFixed(1);
      const to = "translate(" + dx.toFixed(0) + "px, " + dy.toFixed(0) + "px) rotate(" + rot + "deg)";
      el.style.transformBox = "fill-box"; el.style.transformOrigin = "center";
      if (calm() || !el.animate) el.style.transform = to;
      else el.animate([
        { transform: "none" },
        { transform: to, offset: 0.62, easing: "cubic-bezier(.5,0,1,.6)" },
        { transform: "translate(" + dx.toFixed(0) + "px, " + (dy - Math.min(30 / k, dy * 0.12)).toFixed(0) + "px) rotate(" + (rot * 0.8).toFixed(1) + "deg)", offset: 0.8 },
        { transform: to },
      ], { duration: 950, delay: Math.random() * 700, easing: "linear", fill: "forwards" });
      tantrum.undo.push(() => {
        el.getAnimations?.().forEach((a) => a.cancel());
        el.style.transform = "";
        if (!calm() && el.animate) el.animate([{ transform: to }, { transform: "none" }], { duration: 800, delay: Math.random() * 300, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
      });
    });
    return true;
  }

  const scholarOnScreen = () => Boolean(host?.isConnected && host.getClientRects().length && !host.closest("[hidden]"));
  window.AntivergilScholarPrank = () => {
    if (tantrum.on || !scholarOnScreen()) return false;
    const body = host.querySelector("[data-sch-body]");
    const globe = body?.querySelector(".sch-net.is-globe[data-live]");
    const papers = [...(body?.querySelectorAll(".sch-topic .sch-paper") || [])];
    const ladder = body?.querySelector("#sch-stack-detail .sch-ladder");
    const drill = body?.querySelector(".sch-net:not(.is-globe)");
    if (!globe?._prank && !papers.length && !ladder && !drill) return false;
    tantrum.on = true;
    tantrum.body = body.innerHTML.length;
    if (globe?._prank) { globe._prank(true); tantrum.undo.push(() => globe._prank(false)); }
    if (papers.length) reviewerTwo(papers);
    if (ladder) crumbleLadder(ladder);
    if (drill && !dropDrill(drill) && !globe?._prank && !papers.length && !ladder) { tantrum.on = false; return false; }
    tantrum.safety = setTimeout(() => window.AntivergilScholarRestore(), 90000);
    // Leaving Scholar or moving to another view ends the sulk too.
    tantrum.watch = setInterval(() => {
      if (!scholarOnScreen() || (globe && !globe.isConnected) || (ladder && !ladder.isConnected) || (drill && !drill.isConnected) || (papers[0] && !papers[0].isConnected)) window.AntivergilScholarRestore();
    }, 700);
    return true;
  };
  window.AntivergilScholarRestore = () => {
    if (!tantrum.on) return false;
    tantrum.on = false;
    clearTimeout(tantrum.safety);
    clearInterval(tantrum.watch);
    const undo = tantrum.undo;
    tantrum.undo = [];
    undo.forEach((fn) => { try { fn(); } catch {} });
    document.dispatchEvent(new CustomEvent("antivergil-board-restored"));
    return true;
  };

  // Keep the field query (?f= / ?m= / ?t=) when the app asks for the current path, so deep links survive start-up.
  const currentPath = () => pathOf(current) + (current === "stacks" && location.pathname === pathOf("stacks") ? location.search : "");
  window.AntivergilScholar = {
    mount, path: currentPath, title, tools: scholarTools, fieldsForCourse,
    openField: (id) => { showScholar(); return openStacks(() => { stackField = id; }); },
  };
})();
