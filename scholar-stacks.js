/* Scholar · Research stacks: active research fields across computing, the sciences, social sciences, humanities and the arts, each laid out from first principles
   to the research frontier in four levels.
   L1 Foundations (first and second year) · L2 Core (advanced undergraduate and master's)
   L3 Graduate (PhD coursework) · L4 Frontier (open research questions, 2025–26).
   Each level has concepts, a tool stack, readings and courses. A reference is "arxiv:ID",
   "doi:…", a full URL, or empty: an empty reading links to a Google Scholar search for its title,
   and an empty course is shown without a link. */
window.ScholarStacks = [
  {
    id: "foundations", code: "F00", name: "Mathematical foundations", arxiv: ["math.PR", "math.OC", "stat.ML"],
    short: "The shared base under every field below: linear algebra, probability, optimisation, algorithms.",
    why: "Every frontier field here assumes fluency in linear algebra, probability and optimisation. Gaps in this layer are the most common reason graduate students stall.",
    levels: [
      { c: ["Vectors, matrices, eigenvalues, SVD", "Single and multivariable calculus", "Proofs and discrete mathematics", "Probability: random variables, expectation, Bayes' rule", "Programming and data structures"],
        s: "Python, NumPy, Jupyter, Git, LaTeX",
        r: [["Mathematics for Machine Learning", "Deisenroth, Faisal & Ong · 2020", "https://mml-book.github.io"], ["Introduction to Linear Algebra", "Strang · 6th ed.", ""]],
        k: [["MIT 18.06 Linear Algebra", "https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/"], ["Harvard Stat 110 Probability", "https://stat110.net"]] },
      { c: ["Statistical inference: estimators, tests, intervals", "Convex optimisation and gradient methods", "Algorithms: complexity, graphs, dynamic programming", "Numerical linear algebra", "Information theory: entropy, KL divergence"],
        s: "SciPy, pandas, R, C/C++, Linux shell",
        r: [["Convex Optimization", "Boyd & Vandenberghe · 2004", "https://web.stanford.edu/~boyd/cvxbook/"], ["Introduction to Algorithms", "Cormen, Leiserson, Rivest & Stein · 4th ed.", ""]],
        k: [["Stanford EE364A Convex Optimization", "https://web.stanford.edu/class/ee364a/"]] },
      { c: ["Measure-theoretic probability", "High-dimensional probability and concentration", "Stochastic processes and SDEs", "Statistical learning theory: VC, Rademacher, PAC-Bayes", "Non-convex optimisation"],
        s: "JAX, Julia, SymPy",
        r: [["High-Dimensional Probability", "Vershynin · 2018", ""], ["High-Dimensional Statistics", "Wainwright · 2019", ""], ["Elements of Information Theory", "Cover & Thomas · 2006", ""]],
        k: [] },
      { c: ["Theory of deep learning: implicit bias, NTK, feature learning", "Optimal transport", "Random matrix theory for neural networks", "Theory of scaling laws", "Sampling theory behind diffusion models"],
        s: "JAX, POT (Python Optimal Transport)",
        r: [["Understanding deep learning requires rethinking generalization", "Zhang et al. · 2016", "arxiv:1611.03530"], ["Neural Tangent Kernel", "Jacot, Gabriel & Hongler · 2018", "arxiv:1806.07572"], ["Computational Optimal Transport", "Peyré & Cuturi · 2018", "arxiv:1803.00567"]],
        k: [], o: ["Why do over-parameterised networks generalise?", "A predictive theory of scaling laws", "When does gradient descent learn features rather than memorise?"] },
    ],
  },
  {
    id: "llm", code: "F01", name: "Large language models", arxiv: ["cs.CL", "cs.LG"],
    short: "Pretraining, post-training, reasoning and efficient inference for foundation models.",
    why: "Pretrained transformers underpin most of modern AI. The frontier has moved from scale alone to reasoning trained with reinforcement learning, test-time compute, long context and cheaper inference.",
    levels: [
      { c: ["Neural networks and backpropagation", "Embeddings and softmax / cross-entropy", "Tokenisation (BPE)", "n-gram language models", "Gradient descent in practice"],
        s: "Python, PyTorch, Jupyter",
        r: [["Speech and Language Processing", "Jurafsky & Martin · 3rd ed. draft", "https://web.stanford.edu/~jurafsky/slp3/"]],
        k: [["Neural Networks: Zero to Hero", "https://karpathy.ai/zero-to-hero.html"]] },
      { c: ["Attention and the transformer", "Causal vs masked language modelling", "Fine-tuning and transfer learning", "Decoding: greedy, beam, nucleus sampling", "Evaluation: perplexity, benchmarks"],
        s: "PyTorch, Hugging Face Transformers, Datasets, Weights & Biases",
        r: [["Attention Is All You Need", "Vaswani et al. · 2017", "arxiv:1706.03762"], ["BERT", "Devlin et al. · 2018", "arxiv:1810.04805"], ["Language Models are Few-Shot Learners (GPT-3)", "Brown et al. · 2020", "arxiv:2005.14165"]],
        k: [["Stanford CS224N NLP with Deep Learning", "https://web.stanford.edu/class/cs224n/"], ["Hugging Face courses", "https://huggingface.co/learn"]] },
      { c: ["Scaling laws and compute-optimal training", "Mixture-of-experts", "Instruction tuning, RLHF and DPO", "Parameter-efficient fine-tuning (LoRA)", "Retrieval-augmented generation", "Positional encodings and long context (RoPE)"],
        s: "PyTorch FSDP, DeepSpeed, Megatron-LM, TRL, PEFT, vLLM",
        r: [["Scaling Laws for Neural Language Models", "Kaplan et al. · 2020", "arxiv:2001.08361"], ["Training Compute-Optimal LLMs (Chinchilla)", "Hoffmann et al. · 2022", "arxiv:2203.15556"], ["Training LMs to Follow Instructions (InstructGPT)", "Ouyang et al. · 2022", "arxiv:2203.02155"], ["Direct Preference Optimization", "Rafailov et al. · 2023", "arxiv:2305.18290"], ["LoRA", "Hu et al. · 2021", "arxiv:2106.09685"]],
        k: [["Stanford CS336 Language Modeling from Scratch", ""]] },
      { c: ["Reasoning via RL with verifiable rewards", "Test-time compute and search", "State-space and hybrid architectures", "Synthetic data and data curation", "Speculative decoding and quantised inference", "Contamination-resistant evaluation"],
        s: "JAX, Triton, SGLang, vLLM, lm-evaluation-harness",
        r: [["Chain-of-Thought Prompting", "Wei et al. · 2022", "arxiv:2201.11903"], ["DeepSeek-R1", "DeepSeek-AI · 2025", "arxiv:2501.12948"], ["Mamba", "Gu & Dao · 2023", "arxiv:2312.00752"], ["Fast Inference via Speculative Decoding", "Leviathan et al. · 2022", "arxiv:2211.17192"]],
        k: [], o: ["Reliable reasoning and self-verification", "Hallucination and calibrated uncertainty", "Continual learning without retraining", "Running out of high-quality human data"] },
    ],
  },
  {
    id: "generative", code: "F02", name: "Generative models & vision", arxiv: ["cs.CV", "cs.LG"],
    short: "Diffusion and flow models for images, video and 3D, and vision-language models.",
    why: "Diffusion and flow-matching models now generate images, video, audio and 3D scenes. Vision-language models connect perception to language, and video models are being studied as world simulators.",
    levels: [
      { c: ["Images as tensors", "Convolution and CNN classifiers", "Probability distributions and sampling", "Data augmentation", "Train / validation / test discipline"],
        s: "PyTorch, torchvision, OpenCV",
        r: [["Deep Residual Learning (ResNet)", "He et al. · 2015", "arxiv:1512.03385"]],
        k: [["Stanford CS231n", "https://cs231n.stanford.edu"], ["fast.ai Practical Deep Learning", "https://course.fast.ai"]] },
      { c: ["Autoencoders and VAEs", "GANs", "Vision transformers", "Contrastive learning (CLIP)", "Detection and segmentation"],
        s: "timm, Hugging Face Diffusers, PyTorch Lightning",
        r: [["Auto-Encoding Variational Bayes", "Kingma & Welling · 2013", "arxiv:1312.6114"], ["Generative Adversarial Nets", "Goodfellow et al. · 2014", "arxiv:1406.2661"], ["An Image is Worth 16x16 Words (ViT)", "Dosovitskiy et al. · 2020", "arxiv:2010.11929"], ["CLIP", "Radford et al. · 2021", "arxiv:2103.00020"]],
        k: [] },
      { c: ["Denoising diffusion (DDPM)", "Score-based models and SDEs", "Latent diffusion", "Classifier-free guidance", "Flow matching", "Neural radiance fields and Gaussian splatting"],
        s: "Diffusers, JAX, nerfstudio, gsplat",
        r: [["Denoising Diffusion Probabilistic Models", "Ho, Jain & Abbeel · 2020", "arxiv:2006.11239"], ["Score-Based Generative Modeling through SDEs", "Song et al. · 2020", "arxiv:2011.13456"], ["High-Resolution Image Synthesis with Latent Diffusion", "Rombach et al. · 2021", "arxiv:2112.10752"], ["Classifier-Free Diffusion Guidance", "Ho & Salimans · 2022", "arxiv:2207.12598"], ["Flow Matching for Generative Modeling", "Lipman et al. · 2022", "arxiv:2210.02747"], ["3D Gaussian Splatting", "Kerbl et al. · 2023", "arxiv:2308.04079"]],
        k: [["What are Diffusion Models? (Lilian Weng)", "https://lilianweng.github.io/posts/2021-07-11-diffusion-models/"]] },
      { c: ["Diffusion transformers", "Few-step sampling: consistency and distillation", "Video generation and world models", "Unified understanding + generation models", "3D / 4D generation", "Provenance and watermarking"],
        s: "JAX / PyTorch at multi-GPU scale, xFormers, FlashAttention",
        r: [["Scalable Diffusion Models with Transformers (DiT)", "Peebles & Xie · 2022", "arxiv:2212.09748"], ["Consistency Models", "Song et al. · 2023", "arxiv:2303.01469"]],
        k: [], o: ["Physically consistent video", "One-step sampling without quality loss", "Evaluation beyond FID", "Training-data rights and attribution"] },
    ],
  },
  {
    id: "rl", code: "F03", name: "Reinforcement learning & agents", arxiv: ["cs.LG", "cs.AI", "cs.MA"],
    short: "Learning from reward: from bandits to LLM agents that use tools.",
    why: "Reinforcement learning is how today's models learn to reason, and how agents learn to act. Training LLM agents to use tools over long tasks is one of the most active areas of 2025–26.",
    levels: [
      { c: ["Markov decision processes", "Multi-armed bandits", "Dynamic programming", "Monte Carlo methods", "Exploration vs exploitation"],
        s: "Python, NumPy, Gymnasium",
        r: [["Reinforcement Learning: An Introduction", "Sutton & Barto · 2018", "http://incompleteideas.net/book/the-book-2nd.html"]],
        k: [] },
      { c: ["Temporal-difference learning and Q-learning", "Policy gradients and actor-critic", "Deep Q-networks", "PPO", "Reward shaping"],
        s: "Gymnasium, Stable-Baselines3, CleanRL, PyTorch",
        r: [["Playing Atari with Deep RL (DQN)", "Mnih et al. · 2013", "arxiv:1312.5602"], ["Proximal Policy Optimization", "Schulman et al. · 2017", "arxiv:1707.06347"]],
        k: [["OpenAI Spinning Up", "https://spinningup.openai.com"]] },
      { c: ["Model-based RL and planning (MCTS)", "Offline RL", "Multi-agent RL", "RL from human feedback", "Sequence models as policies"],
        s: "JAX, RLlib, MuJoCo, PettingZoo",
        r: [["Mastering Chess and Shogi by Self-Play (AlphaZero)", "Silver et al. · 2017", "arxiv:1712.01815"], ["MuZero", "Schrittwieser et al. · 2019", "arxiv:1911.08265"], ["Offline RL: Tutorial, Review and Perspectives", "Levine et al. · 2020", "arxiv:2005.01643"], ["Decision Transformer", "Chen et al. · 2021", "arxiv:2106.01345"]],
        k: [["Berkeley CS285 Deep RL", "https://rail.eecs.berkeley.edu/deeprlcourse/"]] },
      { c: ["LLM agents with tools", "RL for reasoning (GRPO and successors)", "Reward models and reward hacking", "Long-horizon credit assignment", "Agent benchmarks"],
        s: "TRL, verl, OpenRLHF, SWE-bench harness",
        r: [["ReAct", "Yao et al. · 2022", "arxiv:2210.03629"], ["Toolformer", "Schick et al. · 2023", "arxiv:2302.04761"], ["DeepSeekMath (GRPO)", "Shao et al. · 2024", "arxiv:2402.03300"], ["SWE-bench", "Jimenez et al. · 2023", "arxiv:2310.06770"]],
        k: [], o: ["Credit assignment over hours-long tasks", "Safe exploration in the real world", "Sample efficiency", "Benchmarks that agents can't game"] },
    ],
  },
  {
    id: "robotics", code: "F04", name: "Robotics & embodied AI", arxiv: ["cs.RO"],
    short: "Control, perception and learned policies for robots that act in the physical world.",
    why: "Vision-language-action models, large cross-robot datasets and cheap humanoids have made general-purpose robot learning one of the fastest-moving fields.",
    levels: [
      { c: ["Kinematics and rigid-body transforms", "Linear systems and PID control", "Sensors and actuators", "ROS basics", "C++ and Python for robots"],
        s: "ROS 2, Python, C++, Arduino",
        r: [["Modern Robotics", "Lynch & Park · 2017", ""]],
        k: [] },
      { c: ["Dynamics", "State estimation and Kalman filters", "SLAM", "Motion planning (A*, RRT)", "Optimal control (LQR)"],
        s: "ROS 2, MoveIt, Gazebo, OpenCV, PyBullet",
        r: [["Probabilistic Robotics", "Thrun, Burgard & Fox · 2005", ""]],
        k: [["MIT Robotic Manipulation", "https://manipulation.csail.mit.edu"], ["MIT Underactuated Robotics", "https://underactuated.csail.mit.edu"]] },
      { c: ["Model-predictive control", "Trajectory optimisation", "Imitation learning", "Sim-to-real RL", "Legged locomotion and grasping"],
        s: "MuJoCo, Isaac Lab, Drake, JAX",
        r: [["Diffusion Policy", "Chi et al. · 2023", "arxiv:2303.04137"], ["Learning to Walk in Minutes", "Rudin et al. · 2021", "arxiv:2109.11978"]],
        k: [] },
      { c: ["Vision-language-action models", "Cross-embodiment datasets", "Humanoids and dexterous hands", "World models for planning", "Tactile sensing"],
        s: "LeRobot, OpenVLA, Isaac Lab, MuJoCo MJX",
        r: [["RT-2", "Brohan et al. · 2023", "arxiv:2307.15818"], ["Open X-Embodiment", "Open X-Embodiment Collaboration · 2023", "arxiv:2310.08864"], ["OpenVLA", "Kim et al. · 2024", "arxiv:2406.09246"]],
        k: [], o: ["How much data do robots need, and from where?", "Generalising to unseen homes and objects", "Safety and reliability around people"] },
    ],
  },
  {
    id: "safety", code: "F05", name: "AI safety & interpretability", arxiv: ["cs.AI", "cs.LG", "cs.CY"],
    short: "Understanding what models compute, and keeping capable systems under human control.",
    why: "As models grow more capable, labs and governments need ways to look inside them, to evaluate dangerous capabilities and to supervise systems that may outperform their overseers.",
    levels: [
      { c: ["Specification and reward misspecification", "Bias and fairness", "Robustness basics", "Societal impacts of AI"],
        s: "Python, PyTorch",
        r: [["Concrete Problems in AI Safety", "Amodei et al. · 2016", "arxiv:1606.06565"]],
        k: [] },
      { c: ["Adversarial examples", "Fairness metrics", "RLHF and its failure modes", "Red teaming and evaluations"],
        s: "PyTorch, Inspect, Hugging Face",
        r: [["Explaining and Harnessing Adversarial Examples", "Goodfellow, Shlens & Szegedy · 2014", "arxiv:1412.6572"], ["Introduction to AI Safety, Ethics and Society", "Hendrycks · 2024", ""]],
        k: [] },
      { c: ["Mechanistic interpretability: circuits, superposition", "Sparse autoencoders", "Scalable oversight", "Constitutional AI", "Deceptive behaviour and backdoors"],
        s: "TransformerLens, nnsight, SAELens",
        r: [["Toy Models of Superposition", "Elhage et al. · 2022", "arxiv:2209.10652"], ["Constitutional AI", "Bai et al. · 2022", "arxiv:2212.08073"], ["Weak-to-Strong Generalization", "Burns et al. · 2023", "arxiv:2312.09390"], ["Sleeper Agents", "Hubinger et al. · 2024", "arxiv:2401.05566"]],
        k: [] },
      { c: ["Circuit tracing in frontier models", "Chain-of-thought monitoring", "AI control protocols", "Dangerous-capability evaluations", "Machine unlearning"],
        s: "Inspect, TransformerLens, custom eval harnesses",
        r: [["AI Control", "Greenblatt et al. · 2023", "arxiv:2312.06942"]],
        k: [], o: ["Verifying what a model knows or intends", "Overseeing systems smarter than their overseers", "Interpretability that scales to frontier models"] },
    ],
  },
  {
    id: "systems", code: "F06", name: "ML systems & efficient AI", arxiv: ["cs.DC", "cs.AR", "cs.PF"],
    short: "GPUs, kernels, distributed training and fast inference.",
    why: "Compute is the bottleneck of modern AI. People who can write kernels, shard models across thousands of GPUs and halve inference cost are some of the most sought-after researchers.",
    levels: [
      { c: ["Computer architecture and memory hierarchy", "Operating systems", "C and C++", "Concurrency basics", "Linux and the command line"],
        s: "C, C++, Linux, gdb, Make",
        r: [["Computer Systems: A Programmer's Perspective", "Bryant & O'Hallaron · 3rd ed.", ""]],
        k: [] },
      { c: ["GPU architecture", "CUDA programming", "Profiling and roofline analysis", "Distributed systems basics", "Containers and clusters"],
        s: "CUDA, Nsight, PyTorch profiler, Docker, Slurm",
        r: [["Programming Massively Parallel Processors", "Hwu, Kirk & El Hajj · 4th ed.", ""]],
        k: [] },
      { c: ["Data, tensor and pipeline parallelism", "ZeRO and sharded optimisers", "IO-aware attention kernels", "Quantisation", "ML compilers (XLA, TVM)", "Paged KV-cache serving"],
        s: "Triton, JAX/XLA, DeepSpeed, Megatron-LM, NCCL, vLLM",
        r: [["Megatron-LM", "Shoeybi et al. · 2019", "arxiv:1909.08053"], ["ZeRO", "Rajbhandari et al. · 2019", "arxiv:1910.02054"], ["FlashAttention", "Dao et al. · 2022", "arxiv:2205.14135"], ["GPTQ", "Frantar et al. · 2022", "arxiv:2210.17323"], ["PagedAttention (vLLM)", "Kwon et al. · 2023", "arxiv:2309.06180"]],
        k: [["MIT 6.5940 EfficientML", "https://efficientml.ai"]] },
      { c: ["FP8 / FP4 training", "Mixture-of-experts systems", "Million-token context inference", "Hardware–software co-design", "Fault tolerance across 10,000+ GPUs", "Energy efficiency"],
        s: "CUTLASS, Triton, JAX Pallas, SGLang",
        r: [["FlashAttention-3", "Shah et al. · 2024", "arxiv:2407.08608"]],
        k: [], o: ["The memory wall", "Efficient attention for million-token context", "Reliable training at extreme scale"] },
    ],
  },
  {
    id: "bio", code: "F07", name: "AI for biology & molecules", arxiv: ["q-bio.BM", "q-bio.GN", "cs.LG"],
    short: "Protein structure and design, genomics and molecular machine learning.",
    why: "AlphaFold changed structural biology. Generative protein design, biological foundation models and automated labs are now turning prediction into design.",
    levels: [
      { c: ["Molecular and cell biology", "Genetics and the central dogma", "Organic chemistry basics", "Statistics for experiments", "Python for data analysis"],
        s: "Python, Biopython, pandas",
        r: [["Molecular Biology of the Cell", "Alberts et al.", ""]],
        k: [["Rosalind bioinformatics problems", "https://rosalind.info"]] },
      { c: ["Sequence alignment", "Genomics pipelines", "Protein structure basics", "Graph neural networks", "Single-cell RNA-seq"],
        s: "BLAST, RDKit, PyTorch Geometric, scanpy",
        r: [["Semi-Supervised Classification with GCNs", "Kipf & Welling · 2016", "arxiv:1609.02907"]],
        k: [] },
      { c: ["Protein structure prediction", "Equivariant networks", "Protein language models", "Molecular dynamics", "Docking and virtual screening"],
        s: "OpenMM, ColabFold, ESM, JAX",
        r: [["Highly accurate protein structure prediction (AlphaFold2)", "Jumper et al. · 2021", "doi:10.1038/s41586-021-03819-2"], ["E(n) Equivariant GNNs", "Satorras, Hoogeboom & Welling · 2021", "arxiv:2102.09844"], ["Evolutionary-scale prediction of atomic-level protein structure (ESM-2)", "Lin et al. · 2023", "doi:10.1126/science.ade2574"]],
        k: [] },
      { c: ["Generative protein design", "Biomolecular complexes", "Virtual cells and biological foundation models", "ML for materials", "Closed-loop automated labs"],
        s: "RFdiffusion, ProteinMPNN, Boltz, OpenFold",
        r: [["De novo design with RFdiffusion", "Watson et al. · 2023", "doi:10.1038/s41586-023-06415-8"], ["Accurate structure prediction of biomolecular interactions (AlphaFold 3)", "Abramson et al. · 2024", "doi:10.1038/s41586-024-07487-w"]],
        k: [], o: ["From static structure to dynamics and function", "Wet-lab validation at scale", "Generalising beyond the training distribution"] },
    ],
  },
  {
    id: "quantum", code: "F08", name: "Quantum computing", arxiv: ["quant-ph"],
    short: "Qubits, algorithms, error correction and the path to fault tolerance.",
    why: "Error correction below threshold has been demonstrated in hardware. The race is now to build logical qubits and find the first useful advantage.",
    levels: [
      { c: ["Complex linear algebra", "Qubits, gates and measurement", "Quantum circuits", "Superposition and entanglement"],
        s: "Python, Qiskit",
        r: [["Quantum Computation and Quantum Information", "Nielsen & Chuang · 2010", ""]],
        k: [["Quantum Country", "https://quantum.country"], ["IBM Quantum Learning", "https://learning.quantum.ibm.com"]] },
      { c: ["Deutsch–Jozsa, Grover, QFT, Shor", "Density matrices and noise", "Quantum channels", "Phase estimation"],
        s: "Qiskit, Cirq, PennyLane",
        r: [["Polynomial-time algorithms for prime factorization (Shor)", "Shor · 1995", "arxiv:quant-ph/9508027"]],
        k: [] },
      { c: ["Stabilizer codes and the surface code", "Fault tolerance and thresholds", "Variational algorithms (VQE, QAOA)", "Quantum complexity", "Quantum information theory"],
        s: "Stim, PyMatching, QuTiP",
        r: [["Quantum Computing in the NISQ era", "Preskill · 2018", "arxiv:1801.00862"], ["Surface codes: towards practical large-scale quantum computation", "Fowler et al. · 2012", "arxiv:1208.0928"], ["A variational eigenvalue solver (VQE)", "Peruzzo et al. · 2013", "arxiv:1304.3061"], ["QAOA", "Farhi, Goldstone & Gutmann · 2014", "arxiv:1411.4028"]],
        k: [["Caltech Ph219 notes (Preskill)", "https://theory.caltech.edu/~preskill/ph219/"]] },
      { c: ["Below-threshold error correction", "qLDPC codes", "Magic-state distillation", "Verifying quantum advantage", "Simulating chemistry and materials", "Real-time decoders"],
        s: "Stim, Sinter, custom FPGA decoders",
        r: [["Quantum error correction below the surface code threshold", "Google Quantum AI · 2024", "arxiv:2408.13687"]],
        k: [], o: ["Scaling to useful fault-tolerant machines", "A useful near-term advantage", "Fast, accurate decoding"] },
    ],
  },
  {
    id: "causal", code: "F09", name: "Causal inference & statistics", arxiv: ["stat.ME", "econ.EM", "stat.ML"],
    short: "Estimating cause and effect from experiments and observational data.",
    why: "Policy, medicine, tech and the social sciences all need causal answers. Combining machine learning with causal identification is one of the most applied research areas right now.",
    levels: [
      { c: ["Linear regression", "Hypothesis tests and p-values", "Experimental design", "Sampling and bias"],
        s: "R, tidyverse, Python, statsmodels",
        r: [["Mastering 'Metrics", "Angrist & Pischke · 2014", ""]],
        k: [] },
      { c: ["Potential outcomes", "Randomised experiments and A/B tests", "Difference-in-differences", "Instrumental variables", "Regression discontinuity", "Matching and weighting"],
        s: "R fixest, Stata, DoWhy",
        r: [["Causal Inference: The Mixtape", "Cunningham · 2021", "https://mixtape.scunning.com"], ["The Effect", "Huntington-Klein · 2021", "https://theeffectbook.net"]],
        k: [] },
      { c: ["DAGs and structural causal models", "Semiparametric efficiency", "Double / debiased machine learning", "Synthetic control", "Heterogeneous treatment effects", "Bayesian hierarchical models"],
        s: "EconML, DoubleML, Stan, PyMC",
        r: [["Causal Inference: What If", "Hernán & Robins · 2020", ""], ["Double/Debiased Machine Learning", "Chernozhukov et al. · 2016", "arxiv:1608.00060"], ["Estimation of heterogeneous treatment effects using random forests", "Wager & Athey · 2015", "arxiv:1510.04342"]],
        k: [] },
      { c: ["Staggered difference-in-differences", "Synthetic difference-in-differences", "Conformal prediction", "Causal inference with text and LLMs", "Experiments with interference", "Causal representation learning"],
        s: "did, synthdid, MAPIE, CausalML",
        r: [["Difference-in-Differences with Multiple Time Periods", "Callaway & Sant'Anna · 2018", "arxiv:1803.09015"], ["Synthetic Difference in Differences", "Arkhangelsky et al. · 2018", "arxiv:1812.09970"], ["A Gentle Introduction to Conformal Prediction", "Angelopoulos & Bates · 2021", "arxiv:2107.07511"]],
        k: [], o: ["High-dimensional confounding", "Interference in networks and markets", "External validity of experiments"] },
    ],
  },
  {
    id: "crypto", code: "F10", name: "Cryptography, security & privacy", arxiv: ["cs.CR"],
    short: "From number theory to zero-knowledge proofs, post-quantum standards and LLM security.",
    why: "Post-quantum migration is under way, zero-knowledge proofs are entering production, and AI systems bring new attack surfaces such as prompt injection.",
    levels: [
      { c: ["Modular arithmetic and number theory", "Symmetric vs public-key encryption", "Hash functions", "Network security basics"],
        s: "Python, OpenSSL, Wireshark",
        r: [["Serious Cryptography", "Aumasson · 2nd ed.", ""]],
        k: [] },
      { c: ["Provable security and reductions", "RSA and elliptic curves", "TLS and authentication", "Software security", "Differential privacy"],
        s: "libsodium, Ghidra, SageMath",
        r: [["A Graduate Course in Applied Cryptography", "Boneh & Shoup", "https://toc.cryptobook.us"], ["The Algorithmic Foundations of Differential Privacy", "Dwork & Roth · 2014", ""]],
        k: [] },
      { c: ["Zero-knowledge proofs and SNARKs", "Secure multi-party computation", "Fully homomorphic encryption", "Lattice cryptography (LWE)", "Formal verification of protocols"],
        s: "circom, arkworks, OpenFHE, Tamarin",
        r: [["On Lattices, Learning with Errors, Random Linear Codes, and Cryptography", "Regev · 2005", ""], ["Fully Homomorphic Encryption Using Ideal Lattices", "Gentry · 2009", ""]],
        k: [] },
      { c: ["Post-quantum migration (FIPS 203/204/205)", "zkVMs and proof systems at scale", "Privacy-preserving machine learning", "LLM security: prompt injection, jailbreaks", "Differential privacy for large models"],
        s: "liboqs, RISC Zero, SP1, garak",
        r: [["Universal and Transferable Adversarial Attacks on Aligned LMs", "Zou et al. · 2023", "arxiv:2307.15043"]],
        k: [], o: ["Practical fully homomorphic encryption", "Secure AI agents with tool access", "Fast post-quantum protocols"] },
    ],
  },
  {
    id: "neuro", code: "F11", name: "Computational neuroscience & BCI", arxiv: ["q-bio.NC"],
    short: "Models of neural computation, and interfaces that decode the brain.",
    why: "Brain–computer interfaces now restore speech to people with paralysis, whole-brain connectomes are being mapped, and neuroscience and AI keep borrowing ideas from each other.",
    levels: [
      { c: ["Neurons and action potentials", "Neuroanatomy basics", "Signals and time series", "Python for data analysis"],
        s: "Python, NumPy, Matplotlib",
        r: [["Principles of Neural Science", "Kandel et al.", ""]],
        k: [["Neuromatch Academy: Computational Neuroscience", "https://compneuro.neuromatch.io"]] },
      { c: ["Neural coding", "Spike-train analysis", "Dynamical systems", "EEG and fMRI analysis", "Signal processing"],
        s: "MNE-Python, Nilearn, Brian2",
        r: [["Theoretical Neuroscience", "Dayan & Abbott · 2001", ""]],
        k: [] },
      { c: ["Population dynamics and latent-variable models", "Efficient coding and the Bayesian brain", "RNN models of cognition", "Neural decoding for BCIs"],
        s: "PyTorch, NWB, DANDI, Suite2p",
        r: [["Neural population dynamics during reaching", "Churchland et al. · 2012", ""], ["Inferring single-trial neural population dynamics (LFADS)", "Pandarinath et al. · 2018", ""]],
        k: [] },
      { c: ["Speech neuroprostheses", "Foundation models of neural data", "Whole-brain connectomics", "NeuroAI: comparing brains and deep nets"],
        s: "PyTorch, NWB, CAVE / connectome tools",
        r: [["A high-performance speech neuroprosthesis", "Willett et al. · 2023", "doi:10.1038/s41586-023-06377-x"], ["Neuronal wiring diagram of an adult brain (FlyWire)", "Dorkenwald et al. · 2024", ""]],
        k: [], o: ["Implants that stay stable for years", "Decoders that generalise across people", "Linking circuits to behaviour"] },
    ],
  },
  {
    id: "econ", code: "F12", name: "Economics", area: "Social sciences", arxiv: ["econ.EM", "econ.GN"],
    short: "Incentives, markets and policy, measured with causal econometrics.",
    why: "Modern economics is built on credible causal designs and large administrative data, and is now studying how AI changes work and productivity.",
    levels: [
      { c: ["Supply, demand and elasticity", "Consumer and producer theory", "Macroeconomic aggregates: GDP, inflation, unemployment", "Regression and hypothesis testing", "Game theory basics"],
        s: "Stata, R, Excel, FRED",
        r: [["Intermediate Microeconomics", "Varian · 9th ed.", ""], ["Introductory Econometrics", "Wooldridge · 7th ed.", ""]],
        k: [["MIT 14.01 Principles of Microeconomics", ""]] },
      { c: ["Instrumental variables and natural experiments", "Difference-in-differences", "Regression discontinuity", "Panel data and fixed effects", "General equilibrium and welfare"],
        s: "Stata, R, fixest, Python, pandas",
        r: [["Mostly Harmless Econometrics", "Angrist & Pischke · 2009", ""], ["Causal Inference: The Mixtape", "Cunningham · 2021", "https://mixtape.scunning.com"]],
        k: [] },
      { c: ["Microeconomic theory: choice, equilibrium, mechanism design", "Dynamic macro: DSGE and heterogeneous agents", "Structural estimation", "Industrial organisation", "Applied econometrics at scale"],
        s: "Julia, Dynare, Python, IPUMS",
        r: [["Microeconomic Theory", "Mas-Colell, Whinston & Green · 1995", ""], ["Recursive Macroeconomic Theory", "Ljungqvist & Sargent · 4th ed.", ""]],
        k: [] },
      { c: ["Staggered difference-in-differences", "Economics of AI and labour", "Machine learning for causal inference", "Climate and energy economics"],
        s: "R, fixest, Python, statsmodels",
        r: [["Difference-in-differences with variation in treatment timing", "Goodman-Bacon · 2021", "doi:10.1016/j.jeconom.2021.03.014"], ["Generative AI at Work", "Brynjolfsson, Li & Raymond · 2025", "doi:10.1093/qje/qjae044"]],
        k: [], o: ["How AI changes wages and jobs", "Measuring productivity in a digital economy", "Pricing climate risk"] },
    ],
  },
  {
    id: "psych", code: "F13", name: "Psychology & cognitive science", area: "Social sciences", src: [["PsyArXiv", "https://osf.io/preprints/psyarxiv"]],
    short: "How minds perceive, learn, decide and feel, tested with experiments.",
    why: "Psychology has rebuilt its methods after the replication crisis and is now comparing human cognition with large AI models.",
    levels: [
      { c: ["Perception, memory and learning", "Development and personality", "Social psychology", "Research design and ethics", "Descriptive and inferential statistics"],
        s: "R, JASP, Qualtrics",
        r: [["Thinking, Fast and Slow", "Kahneman · 2011", ""], ["Discovering Statistics Using R", "Field, Miles & Field · 2012", ""]],
        k: [] },
      { c: ["Experimental design and power", "Mixed-effects models", "Psychometrics and measurement", "Cognitive models of decision making", "Preregistration"],
        s: "R, lme4, PsychoPy, jsPsych, Prolific",
        r: [["False-positive psychology", "Simmons, Nelson & Simonsohn · 2011", "doi:10.1177/0956797611417632"], ["Statistical Rethinking", "McElreath · 2nd ed.", ""]],
        k: [] },
      { c: ["Bayesian cognitive modelling", "Reinforcement learning models of behaviour", "Computational psychiatry", "Large-scale replication"],
        s: "Stan, PyMC, Python, R",
        r: [["Estimating the reproducibility of psychological science", "Open Science Collaboration · 2015", "doi:10.1126/science.aac4716"], ["Bayesian Cognitive Modeling", "Lee & Wagenmakers · 2013", ""]],
        k: [] },
      { c: ["Language models as subjects of cognitive science", "Foundation models of human behaviour", "Many-lab and multi-site studies", "Mental health at population scale"],
        s: "Python, PyTorch, Hugging Face",
        r: [["Using cognitive psychology to understand GPT-3", "Binz & Schulz · 2023", "doi:10.1073/pnas.2218523120"], ["A foundation model to predict and capture human cognition", "Binz et al. · 2025", ""]],
        k: [], o: ["Do models reason like people?", "Findings that hold across cultures", "Measuring wellbeing reliably"] },
    ],
  },
  {
    id: "polisci", code: "F14", name: "Political science", area: "Social sciences", src: [["SocArXiv", "https://osf.io/preprints/socarxiv"]],
    short: "Power, institutions and public opinion, from elections to international order.",
    why: "Political science now combines field experiments, text-as-data and large surveys to study polarisation, democracy and conflict.",
    levels: [
      { c: ["Comparative politics and institutions", "International relations theories", "Political theory: liberty, justice, legitimacy", "Elections and public opinion", "Reading quantitative tables"],
        s: "R, Excel, Zotero",
        r: [["Designing Social Inquiry", "King, Keohane & Verba · 1994", ""], ["Why Nations Fail", "Acemoglu & Robinson · 2012", ""]],
        k: [] },
      { c: ["Survey design and sampling", "Field and survey experiments", "Regression for causal questions", "Case study and process tracing", "Formal models of voting"],
        s: "R, Stata, Qualtrics, QGIS",
        r: [["Field Experiments: Design, Analysis, and Interpretation", "Gerber & Green · 2012", ""], ["Bit by Bit", "Salganik · 2018", "https://www.bitbybitbook.com"]],
        k: [] },
      { c: ["Text as data", "Spatial and network analysis", "Causal inference with observational data", "Game-theoretic models of institutions"],
        s: "R, Python, spaCy, NetworkX",
        r: [["Text as Data", "Grimmer, Roberts & Stewart · 2022", ""], ["Analyzing Politics", "Shepsle · 2nd ed.", ""]],
        k: [] },
      { c: ["Polarisation and misinformation", "LLMs as simulated survey respondents", "Democratic backsliding", "Platform governance"],
        s: "Python, R, Hugging Face",
        r: [["Out of One, Many: Using Language Models to Simulate Human Samples", "Argyle et al. · 2023", "doi:10.1017/pan.2023.2"], ["How Democracies Die", "Levitsky & Ziblatt · 2018", ""]],
        k: [], o: ["Can simulated samples replace surveys?", "What reduces affective polarisation", "Governing AI across borders"] },
    ],
  },
  {
    id: "sociology", code: "F15", name: "Sociology & computational social science", area: "Social sciences", src: [["SocArXiv", "https://osf.io/preprints/socarxiv"]],
    short: "Groups, networks and inequality, studied with interviews and digital traces.",
    why: "Sociology pairs classic qualitative work with networks and digital trace data to study inequality, communities and online life.",
    levels: [
      { c: ["Classical theory: Marx, Weber, Durkheim", "Stratification and inequality", "Race, gender and class", "Qualitative and quantitative methods", "Reading ethnography"],
        s: "R, Excel, Zotero",
        r: [["The Sociological Imagination", "Mills · 1959", ""], ["Suicide", "Durkheim · 1897", ""]],
        k: [] },
      { c: ["Interview and ethnographic methods", "Survey analysis", "Social network analysis", "Qualitative coding", "Mixed methods"],
        s: "NVivo, ATLAS.ti, R, Gephi",
        r: [["The Strength of Weak Ties", "Granovetter · 1973", "doi:10.1086/225469"], ["Bit by Bit", "Salganik · 2018", "https://www.bitbybitbook.com"]],
        k: [] },
      { c: ["Computational text analysis", "Network models and diffusion", "Agent-based simulation", "Causal inference for social data"],
        s: "Python, NetworkX, R, spaCy",
        r: [["Computational Social Science", "Lazer et al. · 2009", "doi:10.1126/science.1167742"], ["Text as Data", "Grimmer, Roberts & Stewart · 2022", ""]],
        k: [] },
      { c: ["Platform data access and ethics", "Algorithmic inequality", "Simulating societies with generative agents", "Mass predictive collaborations"],
        s: "Python, Hugging Face, R",
        r: [["Computational social science: Obstacles and opportunities", "Lazer et al. · 2020", "doi:10.1126/science.aaz8170"], ["Measuring the predictability of life outcomes with a scientific mass collaboration", "Salganik et al. · 2020", "doi:10.1073/pnas.1915006117"]],
        k: [], o: ["Why life outcomes are hard to predict", "Research access to platform data", "Fairness of automated decisions"] },
    ],
  },
  {
    id: "history", code: "F16", name: "History & digital humanities", area: "Humanities", src: [["H-Net", "https://networks.h-net.org"], ["Programming Historian", "https://programminghistorian.org"]],
    short: "Reading the past from sources, now with archives at digital scale.",
    why: "Historians still work from primary sources, but digitised archives, handwriting recognition and mapping now let them read across millions of pages.",
    levels: [
      { c: ["Primary vs secondary sources", "Source criticism and context", "Chronology and periodisation", "Historical argument and evidence", "Citation in Chicago style"],
        s: "Zotero, Tropy",
        r: [["The Historian's Craft", "Bloch · 1949", ""], ["What Is History?", "Carr · 1961", ""]],
        k: [] },
      { c: ["Historiography and schools", "Archival research methods", "Oral history", "Quantitative history", "Digital editions"],
        s: "Zotero, Omeka, QGIS, Voyant Tools",
        r: [["Graphs, Maps, Trees", "Moretti · 2005", ""], ["The Programming Historian", "Lessons in digital methods", "https://programminghistorian.org"]],
        k: [] },
      { c: ["Topic models of archives", "Historical GIS", "Network analysis of correspondence", "Text encoding (TEI)"],
        s: "Python, MALLET, QGIS, Palladio",
        r: [["Quantitative analysis of culture using millions of digitized books", "Michel et al. · 2011", "doi:10.1126/science.1199644"], ["Macroanalysis", "Jockers · 2013", ""]],
        k: [] },
      { c: ["Handwritten text recognition at scale", "Large language models for archives", "Linked open data for heritage", "Silences and bias in digitised archives"],
        s: "Transkribus, Python, IIIF",
        r: [["Digital History", "Cohen & Rosenzweig · 2005", ""], ["Archival research with machine learning", "Survey and case studies", ""]],
        k: [], o: ["Whose records get digitised?", "Trusting machine transcriptions", "Citing data in historical argument"] },
    ],
  },
  {
    id: "philosophy", code: "F17", name: "Philosophy", area: "Humanities", src: [["PhilArchive", "https://philarchive.org"], ["PhilPapers", "https://philpapers.org"]],
    short: "Clear argument about knowledge, mind, value and language.",
    why: "Philosophy trains careful argument, and its questions about mind, ethics and meaning are now central to debates about AI.",
    levels: [
      { c: ["Argument, validity and fallacies", "Epistemology: knowledge and justification", "Ethics: consequences, duties, virtues", "Philosophy of mind", "Formal logic"],
        s: "Stanford Encyclopedia of Philosophy, PhilPapers, Zotero",
        r: [["The Problems of Philosophy", "Russell · 1912", ""], ["Stanford Encyclopedia of Philosophy", "Peer-reviewed reference", "https://plato.stanford.edu"]],
        k: [] },
      { c: ["Metaphysics: identity, causation, modality", "Philosophy of language", "Political philosophy", "Philosophy of science", "Writing a philosophy paper"],
        s: "PhilPapers, LaTeX, Zotero",
        r: [["A Theory of Justice", "Rawls · 1971", ""], ["Naming and Necessity", "Kripke · 1980", ""]],
        k: [] },
      { c: ["Consciousness and the hard problem", "Formal epistemology", "Metaethics", "Modal and philosophical logic"],
        s: "LaTeX, Lean, PhilPapers",
        r: [["Facing up to the problem of consciousness", "Chalmers · 1995", ""], ["Reasons and Persons", "Parfit · 1984", ""]],
        k: [] },
      { c: ["Consciousness and moral status of AI", "Ethics of AI alignment", "Experimental philosophy", "Philosophy of deep learning"],
        s: "PhilPapers, Python",
        r: [["Consciousness in Artificial Intelligence: Insights from the Science of Consciousness", "Butlin et al. · 2023", "arxiv:2308.08708"], ["Artificial Intelligence, Values, and Alignment", "Gabriel · 2020", "arxiv:2001.09768"]],
        k: [], o: ["Could an AI system be conscious?", "Whose values should AI follow?", "What do models understand?"] },
    ],
  },
  {
    id: "literature", code: "F18", name: "Literature & linguistics", area: "Humanities", src: [["LingBuzz", "https://lingbuzz.net"], ["MLA CORE", "https://mla.hcommons.org"]],
    short: "How language works and how texts make meaning, read closely and at scale.",
    why: "Literary study and linguistics now pair close reading and fieldwork with corpora, and large language models raise new questions for both.",
    levels: [
      { c: ["Close reading", "Genre, form and narrative", "Phonetics and phonology", "Syntax and morphology", "Writing a literary argument"],
        s: "Zotero, Voyant Tools",
        r: [["Literary Theory: An Introduction", "Eagleton · 1983", ""], ["An Introduction to Language", "Fromkin, Rodman & Hyams · 11th ed.", ""]],
        k: [] },
      { c: ["Critical theory: structuralism to postcolonialism", "Semantics and pragmatics", "Sociolinguistics", "Corpus methods", "Acoustic analysis of speech"],
        s: "AntConc, Praat, ELAN, R",
        r: [["Distant Reading", "Moretti · 2013", ""], ["Orientalism", "Said · 1978", ""]],
        k: [] },
      { c: ["Computational literary studies", "Formal syntax and semantics", "Language documentation", "Psycholinguistics"],
        s: "Python, spaCy, NLTK, MALLET",
        r: [["Distant Horizons", "Underwood · 2019", ""], ["Macroanalysis", "Jockers · 2013", ""]],
        k: [] },
      { c: ["Language models and linguistic theory", "Endangered language revitalisation", "Cultural analytics with LLMs", "Authorship and style"],
        s: "Python, Hugging Face, Praat",
        r: [["Modern language models refute Chomsky's approach to language", "Piantadosi · 2023", "https://lingbuzz.net/lingbuzz/007180"], ["Climbing towards NLU: On Meaning, Form, and Understanding in the Age of Data", "Bender & Koller · 2020", "doi:10.18653/v1/2020.acl-main.463"]],
        k: [], o: ["What models reveal about grammar", "Keeping small languages alive", "Reading at scale without losing nuance"] },
    ],
  },
  {
    id: "art", code: "F19", name: "Art history & visual culture", area: "Arts & design", src: [["IIIF", "https://iiif.io"]],
    short: "How images and objects are made, seen and valued.",
    why: "Art history now works with high-resolution open collections and computer vision, alongside urgent work on provenance and restitution.",
    levels: [
      { c: ["Visual analysis: form, line, colour", "Periods and movements", "Iconography", "Museums and collections", "Writing about an artwork"],
        s: "Zotero, Tropy",
        r: [["The Story of Art", "Gombrich · 1950", ""], ["Ways of Seeing", "Berger · 1972", ""]],
        k: [] },
      { c: ["Iconology and meaning", "Social history of art", "Photography and mass media", "Material and technical study", "Exhibition history"],
        s: "Omeka, IIIF, ImageJ",
        r: [["Meaning in the Visual Arts", "Panofsky · 1955", ""], ["The Work of Art in the Age of Mechanical Reproduction", "Benjamin · 1935", ""]],
        k: [] },
      { c: ["Provenance research", "Global and decolonial art histories", "Technical art history", "Digital art history"],
        s: "IIIF, Python, Recogito, QGIS",
        r: [["Cultural Analytics", "Manovich · 2020", ""], ["Art and Agency", "Gell · 1998", ""]],
        k: [] },
      { c: ["Computer vision for attribution and style", "Restitution of looted objects", "Authorship and generative images", "Open-access museum collections"],
        s: "Python, PyTorch, IIIF",
        r: [["The Shape of Art History in the Eyes of the Machine", "Elgammal et al. · 2018", "arxiv:1801.07729"], ["Who Owns Antiquity?", "Cuno · 2008", ""]],
        k: [], o: ["Who is the author of a generated image?", "Returning objects to their origin", "Bias in what machines learn to see"] },
    ],
  },
  {
    id: "design", code: "F20", name: "Design & HCI", area: "Arts & design", arxiv: ["cs.HC"],
    short: "Making things people can understand and use, from posters to interfaces.",
    why: "Design and human–computer interaction study how people work with technology, now including how they work alongside AI.",
    levels: [
      { c: ["Typography and layout", "Colour and visual hierarchy", "Sketching and prototyping", "User needs and personas", "Critique"],
        s: "Figma, p5.js, Processing",
        r: [["The Design of Everyday Things", "Norman · 2013 ed.", ""], ["The Visual Display of Quantitative Information", "Tufte · 1983", ""]],
        k: [] },
      { c: ["Interaction design patterns", "Usability testing", "Information visualisation", "Accessibility", "Design systems"],
        s: "Figma, Blender, TouchDesigner",
        r: [["Grid Systems in Graphic Design", "Müller-Brockmann · 1981", ""], ["Don't Make Me Think", "Krug · 3rd ed.", ""]],
        k: [] },
      { c: ["HCI research methods", "Computational design", "Creative coding and generative art", "Mixed and virtual reality"],
        s: "Unity, Python, p5.js",
        r: [["Research through design as a method for interaction design research in HCI", "Zimmerman, Forlizzi & Evenson · 2007", "doi:10.1145/1240624.1240704"], ["Ten Simple Rules for Better Figures", "Rougier, Droettboom & Bourne · 2014", "doi:10.1371/journal.pcbi.1003833"]],
        k: [] },
      { c: ["Human–AI interaction", "Generative agents", "Designing for trust and oversight", "Creativity support with AI"],
        s: "Figma, Python, Hugging Face",
        r: [["Generative Agents: Interactive Simulacra of Human Behavior", "Park et al. · 2023", "arxiv:2304.03442"], ["Guidelines for Human-AI Interaction", "Amershi et al. · 2019", "doi:10.1145/3290605.3300233"]],
        k: [], o: ["When should people trust AI?", "Tools that keep humans creative", "Designing for everyone"] },
    ],
  },
  {
    "id": "computer-vision",
    "code": "F21",
    "name": "Computer vision",
    "area": "Computing & AI",
    "arxiv": [
      "cs.CV",
      "eess.IV"
    ],
    "short": "Teaching machines to recognise, segment and reconstruct the visual world.",
    "why": "Vision models now run in phones, cars, hospitals and robots, and vision-language models are merging seeing with reasoning.",
    "levels": [
      {
        "c": [
          "Image formation and cameras",
          "Filtering and convolution",
          "Edges, corners and feature matching",
          "Linear algebra for images",
          "Basic image classification"
        ],
        "s": "Python, NumPy, OpenCV, scikit-image, Matplotlib",
        "r": [
          [
            "Computer Vision: Algorithms and Applications",
            "Szeliski · 2nd ed. 2022",
            "https://szeliski.org/Book/"
          ],
          [
            "Digital Image Processing",
            "Gonzalez & Woods · 4th ed.",
            ""
          ]
        ],
        "k": [
          [
            "Stanford CS231n Deep Learning for Computer Vision",
            "https://cs231n.stanford.edu"
          ]
        ]
      },
      {
        "c": [
          "Convolutional neural networks",
          "Object detection",
          "Semantic and instance segmentation",
          "Stereo and multi-view geometry",
          "Optical flow and tracking"
        ],
        "s": "PyTorch, torchvision, Detectron2, Ultralytics YOLO, COLMAP",
        "r": [
          [
            "Multiple View Geometry in Computer Vision",
            "Hartley & Zisserman · 2nd ed. 2004",
            ""
          ],
          [
            "Deep Residual Learning for Image Recognition",
            "He, Zhang, Ren & Sun · 2016",
            "arxiv:1512.03385"
          ]
        ],
        "k": [
          [
            "MIT 6.8300 Advances in Computer Vision",
            ""
          ]
        ]
      },
      {
        "c": [
          "Visual SLAM and bundle adjustment",
          "Video understanding and action recognition",
          "Self-supervised representation learning",
          "Vision transformers",
          "Medical image segmentation"
        ],
        "s": "PyTorch, timm, ORB-SLAM3, MONAI, Hugging Face Transformers",
        "r": [
          [
            "An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale",
            "Dosovitskiy et al. · 2021",
            "arxiv:2010.11929"
          ],
          [
            "U-Net: Convolutional Networks for Biomedical Image Segmentation",
            "Ronneberger, Fischer & Brox · 2015",
            "arxiv:1505.04597"
          ]
        ],
        "k": [
          [
            "CMU 16-824 Visual Learning and Recognition",
            ""
          ]
        ]
      },
      {
        "c": [
          "Vision-language models",
          "Promptable segmentation foundation models",
          "Neural radiance fields and Gaussian splatting",
          "Video generation and world models"
        ],
        "s": "PyTorch, OpenCLIP, Hugging Face Transformers, nerfstudio, gsplat",
        "r": [
          [
            "Segment Anything",
            "Kirillov et al. · 2023",
            "arxiv:2304.02643"
          ],
          [
            "3D Gaussian Splatting for Real-Time Radiance Field Rendering",
            "Kerbl, Kopanas, Leimkühler & Drettakis · 2023",
            "arxiv:2308.04079"
          ]
        ],
        "k": [],
        "o": [
          "Do vision-language models really understand space and geometry",
          "Learning 3D and physics from ordinary video",
          "Reliable vision under rare and shifted conditions"
        ]
      }
    ]
  },
  {
    "id": "speech-and-audio",
    "code": "F22",
    "name": "Speech & audio",
    "area": "Computing & AI",
    "arxiv": [
      "eess.AS",
      "cs.SD",
      "cs.CL"
    ],
    "short": "Recognising, generating and understanding speech, music and everyday sound.",
    "why": "Voice is becoming a main interface to AI, and audio models now transcribe, translate and speak in real time across many languages.",
    "levels": [
      {
        "c": [
          "Sampling and quantisation",
          "Fourier transform and spectrograms",
          "Phonetics basics",
          "Digital filters",
          "MFCC and other audio features"
        ],
        "s": "Python, NumPy, librosa, Audacity, Praat",
        "r": [
          [
            "Speech and Language Processing",
            "Jurafsky & Martin · 3rd ed. draft",
            "https://web.stanford.edu/~jurafsky/slp3/"
          ],
          [
            "Fundamentals of Music Processing",
            "Müller · 2nd ed. 2021",
            ""
          ]
        ],
        "k": [
          [
            "Coursera Audio Signal Processing for Music Applications",
            ""
          ]
        ]
      },
      {
        "c": [
          "HMM-GMM acoustic models",
          "CTC and sequence models",
          "Language models for recognition",
          "Speaker embeddings",
          "Text-to-speech pipelines"
        ],
        "s": "PyTorch, torchaudio, Kaldi, ESPnet, SpeechBrain",
        "r": [
          [
            "Deep Speech 2: End-to-End Speech Recognition in English and Mandarin",
            "Amodei et al. · 2016",
            "arxiv:1512.02595"
          ],
          [
            "WaveNet: A Generative Model for Raw Audio",
            "van den Oord et al. · 2016",
            "arxiv:1609.03499"
          ]
        ],
        "k": [
          [
            "Stanford CS224S Spoken Language Processing",
            ""
          ]
        ]
      },
      {
        "c": [
          "Attention and transducer ASR",
          "Neural vocoders",
          "Speaker verification and diarization",
          "Music information retrieval",
          "Sound event detection"
        ],
        "s": "ESPnet, NVIDIA NeMo, pyannote.audio, Essentia, Hugging Face Transformers",
        "r": [
          [
            "wav2vec 2.0: A Framework for Self-Supervised Learning of Speech Representations",
            "Baevski, Zhou, Mohamed & Auli · 2020",
            "arxiv:2006.11477"
          ],
          [
            "Conformer: Convolution-augmented Transformer for Speech Recognition",
            "Gulati et al. · 2020",
            "arxiv:2005.08100"
          ]
        ],
        "k": [
          [
            "CMU 11-751 Speech Recognition and Understanding",
            ""
          ]
        ]
      },
      {
        "c": [
          "Large-scale weakly supervised ASR",
          "Neural audio codecs",
          "Zero-shot voice cloning TTS",
          "Full-duplex spoken dialogue",
          "Audio language models"
        ],
        "s": "Whisper, EnCodec, PyTorch, Hugging Face Transformers, vLLM",
        "r": [
          [
            "Robust Speech Recognition via Large-Scale Weak Supervision",
            "Radford et al. · 2023",
            "arxiv:2212.04356"
          ],
          [
            "Neural Codec Language Models are Zero-Shot Text to Speech Synthesizers",
            "Wang et al. · 2023",
            "arxiv:2301.02111"
          ]
        ],
        "k": [],
        "o": [
          "Speech technology for low-resource languages",
          "Natural turn-taking in voice assistants",
          "Detecting and preventing voice deepfakes"
        ]
      }
    ]
  },
  {
    "id": "algorithms-and-theory",
    "code": "F23",
    "name": "Algorithms & theory",
    "area": "Computing & AI",
    "arxiv": [
      "cs.DS",
      "cs.CC",
      "cs.GT"
    ],
    "short": "What can be computed efficiently, and how to prove it.",
    "why": "Theory sets the limits of computation and keeps producing faster algorithms, while new questions arise from learning systems and online markets.",
    "levels": [
      {
        "c": [
          "Asymptotic analysis",
          "Sorting and searching",
          "Graph traversal",
          "Discrete maths and proofs",
          "Dynamic programming"
        ],
        "s": "Python, C++, Jupyter, LaTeX",
        "r": [
          [
            "Introduction to Algorithms",
            "Cormen, Leiserson, Rivest & Stein · 4th ed. 2022",
            ""
          ],
          [
            "Algorithms",
            "Dasgupta, Papadimitriou & Vazirani · 2006",
            ""
          ]
        ],
        "k": [
          [
            "MIT 6.006 Introduction to Algorithms",
            "https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/"
          ]
        ]
      },
      {
        "c": [
          "NP-completeness and reductions",
          "Network flows",
          "Approximation algorithms",
          "Randomized algorithms",
          "Linear programming"
        ],
        "s": "Python, NetworkX, Gurobi, C++, LaTeX",
        "r": [
          [
            "Algorithm Design",
            "Kleinberg & Tardos · 2005",
            ""
          ],
          [
            "Introduction to the Theory of Computation",
            "Sipser · 3rd ed. 2012",
            ""
          ]
        ],
        "k": [
          [
            "MIT 6.046J Design and Analysis of Algorithms",
            ""
          ]
        ]
      },
      {
        "c": [
          "Complexity classes",
          "PCP and hardness of approximation",
          "The probabilistic method",
          "PAC learning and VC dimension",
          "Mechanism design and equilibria"
        ],
        "s": "LaTeX, SageMath, Python, Lean",
        "r": [
          [
            "Computational Complexity: A Modern Approach",
            "Arora & Barak · 2009",
            ""
          ],
          [
            "Understanding Machine Learning: From Theory to Algorithms",
            "Shalev-Shwartz & Ben-David · 2014",
            ""
          ]
        ],
        "k": [
          [
            "Stanford CS364A Algorithmic Game Theory",
            ""
          ]
        ]
      },
      {
        "c": [
          "Fine-grained complexity",
          "Graph algorithms via continuous optimisation",
          "Learning-augmented algorithms",
          "Theory of deep learning"
        ],
        "s": "Lean, LaTeX, Python, SageMath",
        "r": [
          [
            "Maximum Flow and Minimum-Cost Flow in Almost-Linear Time",
            "Chen, Kyng, Liu, Peng, Probst Gutenberg & Sachdeva · 2022",
            "arxiv:2203.00671"
          ],
          [
            "Algorithms with Predictions",
            "Mitzenmacher & Vassilvitskii · 2020",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Why does deep learning generalise",
          "Is P different from NP",
          "Fair and robust mechanisms for online platforms"
        ]
      }
    ]
  },
  {
    "id": "programming-languages",
    "code": "F24",
    "name": "Programming languages",
    "area": "Computing & AI",
    "arxiv": [
      "cs.PL",
      "cs.LO",
      "cs.SE"
    ],
    "short": "Designing languages, compilers and tools that make programs correct and fast.",
    "why": "Memory-safe languages, verified software and AI code generation all depend on solid language theory and analysis tools.",
    "levels": [
      {
        "c": [
          "Functional programming",
          "Recursion and algebraic data types",
          "Syntax and grammars",
          "Writing an interpreter",
          "Memory, stack and heap"
        ],
        "s": "Python, OCaml, Racket, Haskell, Git",
        "r": [
          [
            "Structure and Interpretation of Computer Programs",
            "Abelson & Sussman · 2nd ed. 1996",
            ""
          ],
          [
            "How to Design Programs",
            "Felleisen, Findler, Flatt & Krishnamurthi · 2nd ed. 2018",
            "https://htdp.org"
          ]
        ],
        "k": [
          [
            "Cornell CS 3110 Data Structures and Functional Programming",
            ""
          ]
        ]
      },
      {
        "c": [
          "Lambda calculus",
          "Type checking and inference",
          "Operational semantics",
          "Parsing and code generation",
          "Dataflow analysis"
        ],
        "s": "OCaml, LLVM, ANTLR, Rust, Coq",
        "r": [
          [
            "Types and Programming Languages",
            "Pierce · 2002",
            ""
          ],
          [
            "Compilers: Principles, Techniques, and Tools",
            "Aho, Lam, Sethi & Ullman · 2nd ed. 2006",
            ""
          ]
        ],
        "k": [
          [
            "Stanford CS143 Compilers",
            ""
          ]
        ]
      },
      {
        "c": [
          "Dependent types",
          "Hoare logic and program logics",
          "Abstract interpretation",
          "Separation logic",
          "SSA and optimising compilers"
        ],
        "s": "Coq, Lean, Agda, LLVM, Z3",
        "r": [
          [
            "Software Foundations",
            "Pierce et al. · online series",
            "https://softwarefoundations.cis.upenn.edu"
          ],
          [
            "Practical Foundations for Programming Languages",
            "Harper · 2nd ed. 2016",
            ""
          ]
        ],
        "k": [
          [
            "CMU 15-312 Foundations of Programming Languages",
            ""
          ]
        ]
      },
      {
        "c": [
          "LLM-based program synthesis",
          "Verified systems and proof automation",
          "Ownership types and memory safety",
          "Probabilistic programming"
        ],
        "s": "Lean, Rust, Dafny, Z3, Verus",
        "r": [
          [
            "Evaluating Large Language Models Trained on Code",
            "Chen et al. · 2021",
            "arxiv:2107.03374"
          ],
          [
            "Competition-Level Code Generation with AlphaCode",
            "Li et al. · 2022",
            "arxiv:2203.07814"
          ]
        ],
        "k": [],
        "o": [
          "Can AI-written code come with proofs of correctness",
          "Migrating legacy C to safe languages",
          "Making formal verification cheap enough for everyday code"
        ]
      }
    ]
  },
  {
    "id": "databases",
    "code": "F25",
    "name": "Databases",
    "area": "Computing & AI",
    "arxiv": [
      "cs.DB"
    ],
    "short": "Storing, querying and processing data reliably at any scale.",
    "why": "Every application and AI system depends on data systems, and vector search and lakehouses are reshaping how data is stored and retrieved.",
    "levels": [
      {
        "c": [
          "Relational model",
          "SQL",
          "Entity-relationship design",
          "Normalisation",
          "Indexes"
        ],
        "s": "PostgreSQL, SQLite, MySQL, Python",
        "r": [
          [
            "Database System Concepts",
            "Silberschatz, Korth & Sudarshan · 7th ed.",
            ""
          ],
          [
            "Database Management Systems",
            "Ramakrishnan & Gehrke · 3rd ed.",
            ""
          ]
        ],
        "k": [
          [
            "CMU 15-445 Database Systems",
            "https://15445.courses.cs.cmu.edu"
          ]
        ]
      },
      {
        "c": [
          "Query processing and optimisation",
          "Transactions and concurrency control",
          "Logging and recovery",
          "Storage and B-trees",
          "Distributed databases"
        ],
        "s": "PostgreSQL, DuckDB, Redis, MongoDB, Apache Spark",
        "r": [
          [
            "Readings in Database Systems (Red Book)",
            "Bailis, Hellerstein & Stonebraker · 5th ed.",
            "http://www.redbook.io"
          ],
          [
            "Designing Data-Intensive Applications",
            "Kleppmann · 2017",
            ""
          ]
        ],
        "k": [
          [
            "Berkeley CS186 Introduction to Database Systems",
            ""
          ]
        ]
      },
      {
        "c": [
          "Cost-based query optimisation",
          "Columnar storage and vectorised execution",
          "Stream processing",
          "Data integration and cleaning",
          "Distributed transactions"
        ],
        "s": "Apache Kafka, Apache Flink, Apache Spark, ClickHouse, Apache Arrow",
        "r": [
          [
            "Access Path Selection in a Relational Database Management System",
            "Selinger et al. · 1979",
            ""
          ],
          [
            "Spanner: Google's Globally-Distributed Database",
            "Corbett et al. · 2012",
            ""
          ]
        ],
        "k": [
          [
            "CMU 15-721 Advanced Database Systems",
            ""
          ]
        ]
      },
      {
        "c": [
          "Vector databases and similarity search",
          "Lakehouse architectures",
          "Learned query optimisation",
          "Text-to-SQL with LLMs"
        ],
        "s": "pgvector, FAISS, Milvus, Apache Iceberg, Delta Lake",
        "r": [
          [
            "Lakehouse: A New Generation of Open Platforms that Unify Data Warehousing and Advanced Analytics",
            "Armbrust, Ghodsi, Xin & Zaharia · 2021",
            ""
          ],
          [
            "Bao: Making Learned Query Optimization Practical",
            "Marcus et al. · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Combining vector search with exact SQL queries",
          "Can LLMs answer questions over databases reliably",
          "Self-tuning databases without a DBA"
        ]
      }
    ]
  },
  {
    "id": "networks-and-distributed",
    "code": "F26",
    "name": "Networks & distributed systems",
    "area": "Computing & AI",
    "arxiv": [
      "cs.NI",
      "cs.DC"
    ],
    "short": "Making many machines communicate and work together reliably.",
    "why": "Cloud services and AI training run on huge clusters, so faster networks and fault-tolerant coordination are central problems.",
    "levels": [
      {
        "c": [
          "Layered network model",
          "TCP/IP and sockets",
          "Routing basics",
          "Processes and threads",
          "Client-server design"
        ],
        "s": "Wireshark, Linux, Python, curl, Docker",
        "r": [
          [
            "Computer Networking: A Top-Down Approach",
            "Kurose & Ross · 8th ed.",
            ""
          ],
          [
            "Operating Systems: Three Easy Pieces",
            "Arpaci-Dusseau & Arpaci-Dusseau · 2018",
            "https://pages.cs.wisc.edu/~remzi/OSTEP/"
          ]
        ],
        "k": [
          [
            "Stanford CS144 Introduction to Computer Networking",
            ""
          ]
        ]
      },
      {
        "c": [
          "Congestion control",
          "Replication",
          "Consistency models",
          "Logical clocks",
          "RPC and microservices"
        ],
        "s": "Go, gRPC, Kubernetes, Mininet, etcd",
        "r": [
          [
            "Distributed Systems",
            "van Steen & Tanenbaum · 4th ed.",
            "https://www.distributed-systems.net"
          ],
          [
            "Time, Clocks, and the Ordering of Events in a Distributed System",
            "Lamport · 1978",
            "doi:10.1145/359545.359563"
          ]
        ],
        "k": [
          [
            "MIT 6.5840 Distributed Systems",
            "https://pdos.csail.mit.edu/6.824/"
          ]
        ]
      },
      {
        "c": [
          "Consensus: Paxos and Raft",
          "Byzantine fault tolerance",
          "Software-defined networking",
          "Internet measurement",
          "Peer-to-peer overlays"
        ],
        "s": "P4, Mininet, TLA+, Jepsen, RIPE Atlas",
        "r": [
          [
            "In Search of an Understandable Consensus Algorithm",
            "Ongaro & Ousterhout · 2014",
            "https://raft.github.io/raft.pdf"
          ],
          [
            "OpenFlow: Enabling Innovation in Campus Networks",
            "McKeown et al. · 2008",
            "doi:10.1145/1355734.1355746"
          ]
        ],
        "k": [
          [
            "CMU 15-440 Distributed Systems",
            ""
          ]
        ]
      },
      {
        "c": [
          "Edge and serverless computing",
          "Networking for AI training clusters",
          "Programmable data planes",
          "Low-earth-orbit satellite networks"
        ],
        "s": "Kubernetes, eBPF, P4, RDMA, NCCL",
        "r": [
          [
            "Efficient Large-Scale Language Model Training on GPU Clusters Using Megatron-LM",
            "Narayanan et al. · 2021",
            "arxiv:2104.04473"
          ],
          [
            "Jupiter Evolving: Transforming Google's Datacenter Network via Optical Circuit Switches and Software-Defined Networking",
            "Poutievski et al. · 2022",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Scaling networks for training across many data centres",
          "Tolerating failures in clusters of 100,000 GPUs",
          "Running services close to users at the edge"
        ]
      }
    ]
  },
  {
    "id": "computer-graphics",
    "code": "F27",
    "name": "Computer graphics",
    "area": "Computing & AI",
    "arxiv": [
      "cs.GR"
    ],
    "short": "Creating, simulating and displaying images, shapes and motion.",
    "why": "Graphics drives games, film, VR and scientific visualisation, and neural rendering is changing how 3D content is captured and made.",
    "levels": [
      {
        "c": [
          "Vectors and transforms",
          "The rasterisation pipeline",
          "Colour and shading",
          "Triangle meshes",
          "Cameras and projection"
        ],
        "s": "OpenGL, WebGL, three.js, Blender, Python",
        "r": [
          [
            "Fundamentals of Computer Graphics",
            "Marschner & Shirley · 5th ed.",
            ""
          ],
          [
            "Ray Tracing in One Weekend",
            "Shirley · 2016",
            "https://raytracing.github.io"
          ]
        ],
        "k": [
          [
            "Berkeley CS184 Computer Graphics and Imaging",
            ""
          ]
        ]
      },
      {
        "c": [
          "Ray tracing",
          "Physically based rendering",
          "Texture mapping",
          "Geometry processing",
          "Keyframe and skeletal animation"
        ],
        "s": "Vulkan, Unity, Unreal Engine, Blender, libigl",
        "r": [
          [
            "Physically Based Rendering: From Theory to Implementation",
            "Pharr, Jakob & Humphreys · 4th ed. 2023",
            "https://pbr-book.org"
          ],
          [
            "Polygon Mesh Processing",
            "Botsch, Kobbelt, Pauly, Alliez & Lévy · 2010",
            ""
          ]
        ],
        "k": [
          [
            "MIT 6.837 Computer Graphics",
            ""
          ]
        ]
      },
      {
        "c": [
          "Monte Carlo light transport",
          "Discrete differential geometry",
          "Physics-based simulation",
          "Computational photography",
          "Scientific visualisation"
        ],
        "s": "Mitsuba, PBRT, Houdini, ParaView, CUDA",
        "r": [
          [
            "The Rendering Equation",
            "Kajiya · 1986",
            "doi:10.1145/15886.15902"
          ],
          [
            "Robust Monte Carlo Methods for Light Transport Simulation",
            "Veach · 1997",
            ""
          ]
        ],
        "k": [
          [
            "CMU 15-462 Computer Graphics",
            ""
          ]
        ]
      },
      {
        "c": [
          "Neural rendering",
          "Differentiable rendering",
          "Real-time path tracing",
          "Generative 3D content",
          "VR and AR displays"
        ],
        "s": "PyTorch, Mitsuba 3, nerfstudio, NVIDIA OptiX, Unreal Engine",
        "r": [
          [
            "NeRF: Representing Scenes as Neural Radiance Fields for View Synthesis",
            "Mildenhall et al. · 2020",
            "arxiv:2003.08934"
          ],
          [
            "Spatiotemporal Reservoir Resampling for Real-Time Ray Tracing with Dynamic Direct Lighting",
            "Bitterli et al. · 2020",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Editable, high-quality 3D assets from text or photos",
          "Photorealistic rendering on mobile and headset hardware",
          "Combining neural and classical rendering"
        ]
      }
    ]
  },
  {
    "id": "recommender-systems",
    "code": "F28",
    "name": "Recommender systems",
    "area": "Computing & AI",
    "arxiv": [
      "cs.IR",
      "cs.LG"
    ],
    "short": "Predicting what people want to watch, buy or read next.",
    "why": "Recommenders shape what billions of people see each day, so their accuracy, fairness and long-term effects matter a great deal.",
    "levels": [
      {
        "c": [
          "Users, items and ratings",
          "Similarity measures",
          "Content-based filtering",
          "Precision, recall and NDCG",
          "Basic statistics"
        ],
        "s": "Python, pandas, scikit-learn, SQL, Jupyter",
        "r": [
          [
            "Recommender Systems: The Textbook",
            "Aggarwal · 2016",
            ""
          ],
          [
            "Introduction to Information Retrieval",
            "Manning, Raghavan & Schütze · 2008",
            "https://nlp.stanford.edu/IR-book/"
          ]
        ],
        "k": [
          [
            "Coursera Recommender Systems Specialization (Minnesota)",
            ""
          ]
        ]
      },
      {
        "c": [
          "Matrix factorisation",
          "Implicit feedback",
          "Learning to rank",
          "Two-tower retrieval",
          "A/B testing"
        ],
        "s": "PyTorch, implicit, LightFM, Surprise, FAISS",
        "r": [
          [
            "Matrix Factorization Techniques for Recommender Systems",
            "Koren, Bell & Volinsky · 2009",
            "doi:10.1109/MC.2009.263"
          ],
          [
            "Collaborative Filtering for Implicit Feedback Datasets",
            "Hu, Koren & Volinsky · 2008",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Deep recommendation models",
          "Sequential recommendation",
          "Bandits and off-policy evaluation",
          "Fairness and exposure",
          "Causal inference for recommendation"
        ],
        "s": "TensorFlow Recommenders, RecBole, PyTorch, Vowpal Wabbit, Apache Spark",
        "r": [
          [
            "Self-Attentive Sequential Recommendation",
            "Kang & McAuley · 2018",
            "arxiv:1808.09781"
          ],
          [
            "Trustworthy Online Controlled Experiments",
            "Kohavi, Tang & Xu · 2020",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Generative retrieval with semantic IDs",
          "LLMs as recommenders",
          "Long-term user wellbeing",
          "Scaling laws for recommendation"
        ],
        "s": "PyTorch, TorchRec, Hugging Face Transformers, FAISS, Ray",
        "r": [
          [
            "Recommender Systems with Generative Retrieval",
            "Rajput et al. · 2023",
            "arxiv:2305.05065"
          ],
          [
            "Actions Speak Louder than Words: Trillion-Parameter Sequential Transducers for Generative Recommendations",
            "Zhai et al. · 2024",
            "arxiv:2402.17152"
          ]
        ],
        "k": [],
        "o": [
          "Optimising for long-term satisfaction instead of clicks",
          "Measuring and limiting filter bubbles",
          "When do generative recommenders beat classic ones"
        ]
      }
    ]
  },
  {
    "id": "autonomous-vehicles",
    "code": "F29",
    "name": "Autonomous vehicles",
    "area": "Computing & AI",
    "arxiv": [
      "cs.RO",
      "cs.CV",
      "eess.SY"
    ],
    "short": "Cars, robots and drones that sense, decide and drive themselves.",
    "why": "Robotaxis now operate in several cities, and proving they are safe in rare situations remains the main obstacle to wider use.",
    "levels": [
      {
        "c": [
          "Vehicle kinematics",
          "Sensors: camera, lidar, radar, GPS, IMU",
          "Probability and Bayes filters",
          "PID feedback control",
          "Coordinate frames"
        ],
        "s": "Python, ROS 2, MATLAB, Arduino, Gazebo",
        "r": [
          [
            "Probabilistic Robotics",
            "Thrun, Burgard & Fox · 2005",
            ""
          ],
          [
            "Feedback Systems: An Introduction for Scientists and Engineers",
            "Åström & Murray · 2nd ed. 2021",
            ""
          ]
        ],
        "k": [
          [
            "Coursera Self-Driving Cars Specialization (Toronto)",
            ""
          ]
        ]
      },
      {
        "c": [
          "Kalman and particle filters",
          "Localisation and mapping",
          "Object detection from lidar and camera",
          "Path planning: A* and RRT",
          "Model predictive control"
        ],
        "s": "ROS 2, CARLA, OpenCV, PCL, Autoware",
        "r": [
          [
            "Planning Algorithms",
            "LaValle · 2006",
            "http://lavalle.pl/planning/"
          ],
          [
            "Vehicle Dynamics and Control",
            "Rajamani · 2nd ed. 2012",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Bird's-eye-view perception",
          "Multi-agent trajectory prediction",
          "Planning under uncertainty",
          "Multi-sensor fusion",
          "Safety standards: ISO 26262 and SOTIF"
        ],
        "s": "PyTorch, nuScenes devkit, Waymo Open Dataset, CARLA, Apollo",
        "r": [
          [
            "nuScenes: A Multimodal Dataset for Autonomous Driving",
            "Caesar et al. · 2020",
            "arxiv:1903.11027"
          ],
          [
            "PointPillars: Fast Encoders for Object Detection from Point Clouds",
            "Lang et al. · 2019",
            "arxiv:1812.05784"
          ]
        ],
        "k": []
      },
      {
        "c": [
          "End-to-end driving models",
          "World models and closed-loop simulation",
          "Scenario-based safety validation",
          "Autonomous drone flight"
        ],
        "s": "PyTorch, CARLA, nuPlan, PX4, AirSim",
        "r": [
          [
            "Planning-oriented Autonomous Driving",
            "Hu et al. · 2023",
            "arxiv:2212.10156"
          ],
          [
            "Champion-level drone racing using deep reinforcement learning",
            "Kaufmann et al. · 2023",
            "doi:10.1038/s41586-023-06419-4"
          ]
        ],
        "k": [],
        "o": [
          "How to prove a self-driving system is safe enough",
          "Handling rare events never seen in training",
          "Can simulation replace most road testing"
        ]
      }
    ]
  },
  {
    "id": "pure-mathematics",
    "code": "F30",
    "name": "Pure mathematics",
    "area": "Mathematics & natural sciences",
    "arxiv": [
      "math.AG",
      "math.NT",
      "math.AT",
      "math.CO",
      "math.LO"
    ],
    "short": "Structures, patterns and proofs studied for their own sake.",
    "why": "Pure mathematics supplies the language of science, and computer proof assistants are now changing how proofs are checked and found.",
    "levels": [
      {
        "c": [
          "Proof techniques",
          "Linear algebra",
          "Real analysis",
          "Groups and rings",
          "Sets, functions and relations"
        ],
        "s": "LaTeX, Overleaf, SageMath, GeoGebra",
        "r": [
          [
            "Linear Algebra Done Right",
            "Axler · 4th ed. 2024",
            "https://linear.axler.net"
          ],
          [
            "Principles of Mathematical Analysis",
            "Rudin · 3rd ed. 1976",
            ""
          ]
        ],
        "k": [
          [
            "MIT 18.100A Real Analysis",
            ""
          ]
        ]
      },
      {
        "c": [
          "Fields and Galois theory",
          "Point-set topology",
          "Complex analysis",
          "Elementary number theory",
          "Graph theory and combinatorics"
        ],
        "s": "SageMath, GAP, PARI/GP, Mathematica, LaTeX",
        "r": [
          [
            "Abstract Algebra",
            "Dummit & Foote · 3rd ed. 2004",
            ""
          ],
          [
            "Topology",
            "Munkres · 2nd ed. 2000",
            ""
          ]
        ],
        "k": [
          [
            "MIT 18.701 Algebra I",
            ""
          ]
        ]
      },
      {
        "c": [
          "Algebraic topology",
          "Commutative algebra and algebraic geometry",
          "Measure theory and functional analysis",
          "Smooth manifolds and differential geometry",
          "Model theory and logic"
        ],
        "s": "Lean, Macaulay2, SageMath, Magma, LaTeX",
        "r": [
          [
            "Algebraic Topology",
            "Hatcher · 2002",
            "https://pi.math.cornell.edu/~hatcher/AT/ATpage.html"
          ],
          [
            "Algebraic Geometry",
            "Hartshorne · 1977",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Formalised mathematics",
          "The Langlands program",
          "Additive combinatorics",
          "Ramsey theory"
        ],
        "s": "Lean, Mathlib, SageMath, LMFDB",
        "r": [
          [
            "An exponential improvement for diagonal Ramsey",
            "Campos, Griffiths, Morris & Sahasrabudhe · 2023",
            "arxiv:2303.09521"
          ],
          [
            "On a conjecture of Marton",
            "Gowers, Green, Manners & Tao · 2023",
            "arxiv:2311.05762"
          ]
        ],
        "k": [],
        "o": [
          "Can AI help discover and check new proofs",
          "How far the Langlands correspondences extend",
          "Exact growth rates of Ramsey numbers"
        ]
      }
    ]
  },
  {
    "id": "applied-mathematics",
    "code": "F31",
    "name": "Applied mathematics",
    "area": "Mathematics & natural sciences",
    "arxiv": [
      "math.NA",
      "math.DS",
      "math.AP",
      "physics.flu-dyn",
      "q-bio.QM"
    ],
    "short": "Mathematical models and methods for real systems in science and engineering.",
    "why": "Climate, epidemics and engineering design all rely on solving equations, and machine learning is now joining classical numerical methods.",
    "levels": [
      {
        "c": [
          "Calculus",
          "Ordinary differential equations",
          "Linear algebra",
          "Probability",
          "Basic numerical methods"
        ],
        "s": "Python, NumPy, SciPy, MATLAB, Jupyter",
        "r": [
          [
            "Elementary Differential Equations and Boundary Value Problems",
            "Boyce & DiPrima · 11th ed.",
            ""
          ],
          [
            "Introduction to Linear Algebra",
            "Strang · 6th ed. 2023",
            ""
          ]
        ],
        "k": [
          [
            "MIT 18.03 Differential Equations",
            ""
          ]
        ]
      },
      {
        "c": [
          "Partial differential equations",
          "Nonlinear dynamics and chaos",
          "Numerical linear algebra",
          "Fourier analysis",
          "Models in mathematical biology"
        ],
        "s": "SciPy, MATLAB, Julia, FEniCS, Mathematica",
        "r": [
          [
            "Nonlinear Dynamics and Chaos",
            "Strogatz · 2nd ed. 2015",
            ""
          ],
          [
            "Numerical Linear Algebra",
            "Trefethen & Bau · 1997",
            ""
          ]
        ],
        "k": [
          [
            "MIT 18.085 Computational Science and Engineering I",
            ""
          ]
        ]
      },
      {
        "c": [
          "Finite element and spectral methods",
          "Asymptotic and perturbation methods",
          "Computational fluid dynamics",
          "Inverse problems and regularisation",
          "Stochastic differential equations"
        ],
        "s": "FEniCS, Firedrake, PETSc, OpenFOAM, DifferentialEquations.jl",
        "r": [
          [
            "Partial Differential Equations",
            "Evans · 2nd ed. 2010",
            ""
          ],
          [
            "Advanced Mathematical Methods for Scientists and Engineers",
            "Bender & Orszag · 1978",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Physics-informed machine learning",
          "Neural operators",
          "Data-driven discovery of dynamics",
          "Uncertainty quantification"
        ],
        "s": "PyTorch, JAX, DeepXDE, PySINDy, Dedalus",
        "r": [
          [
            "Fourier Neural Operator for Parametric Partial Differential Equations",
            "Li et al. · 2021",
            "arxiv:2010.08895"
          ],
          [
            "Physics-informed machine learning",
            "Karniadakis et al. · 2021",
            "doi:10.1038/s42254-021-00314-5"
          ]
        ],
        "k": [],
        "o": [
          "When can learned solvers be trusted over classical ones",
          "Modelling turbulence accurately and cheaply",
          "Recovering hidden equations from noisy data"
        ]
      }
    ]
  },
  {
    "id": "operations-research",
    "code": "F32",
    "name": "Operations research",
    "area": "Mathematics & natural sciences",
    "arxiv": [
      "math.OC"
    ],
    "short": "Mathematical models that help organisations decide, plan and allocate resources.",
    "why": "Supply chains, ride-hailing, airlines and cloud computing all run on optimisation, and machine learning is now reshaping how these decisions are made.",
    "levels": [
      {
        "c": [
          "Linear programming and the simplex method",
          "Duality and sensitivity analysis",
          "Probability and Markov chains",
          "Basic queueing models",
          "Decision analysis"
        ],
        "s": "Excel Solver, Python, PuLP, R",
        "r": [
          [
            "Introduction to Operations Research",
            "Hillier & Lieberman · 11th ed.",
            ""
          ],
          [
            "Operations Research: An Introduction",
            "Taha · 10th ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 15.053 Optimization Methods in Management Science",
            ""
          ]
        ]
      },
      {
        "c": [
          "Integer and mixed-integer programming",
          "Network flows",
          "Dynamic programming",
          "Inventory and supply chain models",
          "Discrete-event simulation"
        ],
        "s": "Gurobi, Pyomo, OR-Tools, SimPy, AnyLogic",
        "r": [
          [
            "Introduction to Linear Optimization",
            "Bertsimas & Tsitsiklis · 1997",
            ""
          ],
          [
            "Integer Programming",
            "Wolsey · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Convex optimization",
          "Stochastic and robust optimization",
          "Markov decision processes",
          "Queueing networks and heavy-traffic limits",
          "Revenue management and pricing"
        ],
        "s": "Gurobi, CPLEX, JuMP, CVXPY, Julia",
        "r": [
          [
            "Convex Optimization",
            "Boyd & Vandenberghe · 2004",
            "https://web.stanford.edu/~boyd/cvxbook/"
          ],
          [
            "Introduction to Stochastic Programming",
            "Birge & Louveaux · 2nd ed.",
            ""
          ]
        ],
        "k": [
          [
            "Stanford EE364A Convex Optimization",
            ""
          ]
        ]
      },
      {
        "c": [
          "Machine learning for combinatorial optimization",
          "Decision-focused learning",
          "Data-driven and contextual optimization",
          "Online marketplaces and matching"
        ],
        "s": "PyTorch, Gurobi, OR-Tools, Ecole",
        "r": [
          [
            "Machine learning for combinatorial optimization: a methodological tour d'horizon",
            "Bengio, Lodi & Prouvost · 2021",
            "arxiv:1811.06128"
          ],
          [
            "Smart \"Predict, then Optimize\"",
            "Elmachtoub & Grigas · 2022",
            "arxiv:1710.08005"
          ]
        ],
        "k": [],
        "o": [
          "Can learned heuristics beat classic solvers reliably",
          "Making supply chains resilient to shocks",
          "Fair and efficient matching in two-sided markets"
        ]
      }
    ]
  },
  {
    "id": "physics",
    "code": "F33",
    "name": "Physics",
    "area": "Mathematics & natural sciences",
    "arxiv": [
      "cond-mat",
      "hep-th",
      "hep-ph",
      "quant-ph",
      "physics.optics",
      "physics.plasm-ph"
    ],
    "short": "The basic laws of matter, energy, space and time.",
    "why": "Physics underpins quantum computing, new materials and fusion energy, all of which are moving quickly from lab to industry.",
    "levels": [
      {
        "c": [
          "Newtonian mechanics",
          "Electricity and magnetism",
          "Waves and optics",
          "Thermodynamics",
          "Calculus and linear algebra for physics"
        ],
        "s": "Python, NumPy, Matplotlib, oscilloscope, multimeter",
        "r": [
          [
            "Fundamentals of Physics",
            "Halliday, Resnick & Walker · 12th ed.",
            ""
          ],
          [
            "The Feynman Lectures on Physics",
            "Feynman, Leighton & Sands · 1964",
            "https://www.feynmanlectures.caltech.edu"
          ]
        ],
        "k": [
          [
            "MIT 8.01 Classical Mechanics",
            ""
          ]
        ]
      },
      {
        "c": [
          "Quantum mechanics: states, operators, spin",
          "Classical electrodynamics",
          "Statistical mechanics",
          "Special relativity",
          "Solid-state physics basics"
        ],
        "s": "Python, SciPy, Mathematica, QuTiP, LabVIEW",
        "r": [
          [
            "Introduction to Quantum Mechanics",
            "Griffiths & Schroeter · 3rd ed.",
            ""
          ],
          [
            "Introduction to Electrodynamics",
            "Griffiths · 5th ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 8.04 Quantum Physics I",
            ""
          ]
        ]
      },
      {
        "c": [
          "Quantum field theory",
          "Many-body and condensed matter theory",
          "Advanced statistical physics and phase transitions",
          "Nonlinear and quantum optics",
          "Plasma physics"
        ],
        "s": "Mathematica, Julia, ITensor, Quantum ESPRESSO, ROOT",
        "r": [
          [
            "An Introduction to Quantum Field Theory",
            "Peskin & Schroeder · 1995",
            ""
          ],
          [
            "Condensed Matter Field Theory",
            "Altland & Simons · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Quantum error correction",
          "Moiré and topological materials",
          "Physics beyond the Standard Model",
          "Neutral-atom and trapped-ion simulators"
        ],
        "s": "Qiskit, Cirq, ITensor, Python",
        "r": [
          [
            "Logical quantum processor based on reconfigurable atom arrays",
            "Bluvstein et al. · 2024",
            "arxiv:2312.03982"
          ],
          [
            "Quantum error correction below the surface code threshold",
            "Google Quantum AI · 2025",
            "arxiv:2408.13687"
          ]
        ],
        "k": [],
        "o": [
          "What is dark matter made of",
          "How to build a fault-tolerant quantum computer",
          "What explains high-temperature superconductivity"
        ]
      }
    ]
  },
  {
    "id": "astrophysics",
    "code": "F34",
    "name": "Astrophysics",
    "area": "Mathematics & natural sciences",
    "arxiv": [
      "astro-ph.CO",
      "astro-ph.EP",
      "astro-ph.GA",
      "astro-ph.HE",
      "astro-ph.SR",
      "gr-qc"
    ],
    "short": "The physics of stars, galaxies, planets and the universe as a whole.",
    "why": "JWST, gravitational-wave detectors and huge sky surveys are delivering data faster than ever, testing our basic model of the cosmos.",
    "levels": [
      {
        "c": [
          "Gravity and orbits",
          "Light, spectra and telescopes",
          "Stellar structure basics",
          "The Hubble expansion",
          "Astronomical coordinates and magnitudes"
        ],
        "s": "Python, Astropy, Stellarium, DS9",
        "r": [
          [
            "An Introduction to Modern Astrophysics",
            "Carroll & Ostlie · 2nd ed.",
            ""
          ],
          [
            "Astrophysics in a Nutshell",
            "Maoz · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Stellar evolution and nucleosynthesis",
          "Galaxy structure and dynamics",
          "Radiative processes",
          "Exoplanet detection methods",
          "Data reduction and photometry"
        ],
        "s": "Astropy, photutils, MESA, SAOImage DS9, IRAF",
        "r": [
          [
            "Radiative Processes in Astrophysics",
            "Rybicki & Lightman · 1979",
            ""
          ],
          [
            "Galactic Dynamics",
            "Binney & Tremaine · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Physical cosmology and the CMB",
          "General relativity and compact objects",
          "Galaxy formation",
          "Radio interferometry",
          "Bayesian inference for astronomy"
        ],
        "s": "CAMB, CLASS, emcee, CASA, GADGET",
        "r": [
          [
            "Physical Foundations of Cosmology",
            "Mukhanov · 2005",
            ""
          ],
          [
            "Gravitation",
            "Misner, Thorne & Wheeler · 1973",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Dark energy from large surveys",
          "Gravitational-wave populations",
          "Exoplanet atmospheres with JWST",
          "Early galaxies and reionization"
        ],
        "s": "Python, Bilby, PyCBC, JAX",
        "r": [
          [
            "GWTC-3: Compact binary coalescences observed by LIGO and Virgo during the second part of the third observing run",
            "LIGO, Virgo & KAGRA Collaboration · 2021",
            "arxiv:2111.03606"
          ],
          [
            "DESI 2024 VI: Cosmological constraints from the measurements of baryon acoustic oscillations",
            "DESI Collaboration · 2024",
            "arxiv:2404.03002"
          ]
        ],
        "k": [],
        "o": [
          "Is dark energy changing over time",
          "Why measurements of the Hubble constant disagree",
          "How the first galaxies grew so fast"
        ]
      }
    ]
  },
  {
    "id": "chemistry",
    "code": "F35",
    "name": "Chemistry",
    "area": "Mathematics & natural sciences",
    "src": [
      [
        "ChemRxiv",
        "https://chemrxiv.org"
      ]
    ],
    "short": "How atoms bond, molecules react and new substances are made.",
    "why": "Chemistry drives drugs, clean energy and sustainable materials, and AI plus lab automation are changing how molecules are designed and made.",
    "levels": [
      {
        "c": [
          "Atomic structure and bonding",
          "Stoichiometry and equilibrium",
          "Acids, bases and redox",
          "Organic functional groups",
          "Basic lab techniques and safety"
        ],
        "s": "ChemDraw, Avogadro, Excel, UV-Vis spectrometer",
        "r": [
          [
            "Chemistry: The Central Science",
            "Brown, LeMay et al. · 15th ed.",
            ""
          ],
          [
            "Organic Chemistry",
            "Clayden, Greeves & Warren · 2nd ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 5.111 Principles of Chemical Science",
            ""
          ]
        ]
      },
      {
        "c": [
          "Reaction mechanisms and synthesis",
          "Thermodynamics and kinetics",
          "Spectroscopy: NMR, IR, MS",
          "Coordination chemistry",
          "Chromatography and analytical methods"
        ],
        "s": "MestReNova, ChemDraw, Reaxys, SciFinder, HPLC",
        "r": [
          [
            "Physical Chemistry",
            "Atkins & de Paula · 12th ed.",
            ""
          ],
          [
            "Inorganic Chemistry",
            "Housecroft & Sharpe · 5th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Quantum chemistry and DFT",
          "Molecular dynamics",
          "Homogeneous and heterogeneous catalysis",
          "Advanced organic synthesis and retrosynthesis",
          "Organometallic chemistry"
        ],
        "s": "Gaussian, ORCA, Psi4, GROMACS, RDKit",
        "r": [
          [
            "Modern Quantum Chemistry",
            "Szabo & Ostlund · 1996",
            ""
          ],
          [
            "Modern Physical Organic Chemistry",
            "Anslyn & Dougherty · 2006",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Machine-learned interatomic potentials",
          "Self-driving labs",
          "LLM agents for chemistry",
          "Sustainable catalysis and CO2 conversion"
        ],
        "s": "RDKit, PyTorch, ASE, MACE, AiZynthFinder",
        "r": [
          [
            "Augmenting large language models with chemistry tools",
            "Bran et al. · 2024",
            "arxiv:2304.05376"
          ],
          [
            "Autonomous chemical research with large language models",
            "Boiko et al. · 2023",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Can AI plan and run reliable syntheses",
          "Cheap catalysts to replace rare metals",
          "Turning CO2 into useful products at scale"
        ]
      }
    ]
  },
  {
    "id": "materials-science",
    "code": "F36",
    "name": "Materials science",
    "area": "Mathematics & natural sciences",
    "arxiv": [
      "cond-mat.mtrl-sci",
      "cond-mat.soft"
    ],
    "short": "How the structure of materials controls their properties and uses.",
    "why": "Better batteries, chips, solar cells and lighter alloys all depend on new materials, and computation now speeds up their discovery.",
    "levels": [
      {
        "c": [
          "Crystal structures and defects",
          "Phase diagrams",
          "Mechanical properties",
          "Classes of materials: metals, ceramics, polymers",
          "Diffusion"
        ],
        "s": "Excel, Python, VESTA, optical microscope",
        "r": [
          [
            "Materials Science and Engineering: An Introduction",
            "Callister & Rethwisch · 10th ed.",
            ""
          ],
          [
            "Introduction to Solid State Physics",
            "Kittel · 8th ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 3.091 Introduction to Solid-State Chemistry",
            ""
          ]
        ]
      },
      {
        "c": [
          "Thermodynamics of materials",
          "Electronic and optical properties",
          "Polymer science",
          "Electrochemistry and batteries",
          "Characterisation: XRD, SEM, TEM"
        ],
        "s": "pymatgen, Materials Project, ImageJ, Thermo-Calc",
        "r": [
          [
            "Introduction to the Thermodynamics of Materials",
            "Gaskell & Laughlin · 6th ed.",
            ""
          ],
          [
            "Polymer Physics",
            "Rubinstein & Colby · 2003",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Density functional theory for materials",
          "Phase-field and multiscale modelling",
          "Nanomaterials and 2D materials",
          "Physical metallurgy",
          "Defect and interface physics"
        ],
        "s": "VASP, Quantum ESPRESSO, LAMMPS, ASE, OVITO",
        "r": [
          [
            "Electronic Structure: Basic Theory and Practical Methods",
            "Martin · 2nd ed.",
            ""
          ],
          [
            "Physical Metallurgy Principles",
            "Reed-Hill & Abbaschian · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "AI-driven materials discovery",
          "Autonomous labs",
          "Solid-state batteries",
          "Universal machine-learned potentials"
        ],
        "s": "PyTorch, MACE, CHGNet, pymatgen, matminer",
        "r": [
          [
            "Scaling deep learning for materials discovery",
            "Merchant et al. · 2023",
            ""
          ],
          [
            "An autonomous laboratory for the accelerated synthesis of novel materials",
            "Szymanski et al. · 2023",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Which predicted materials can actually be made",
          "Safe high-energy batteries without rare metals",
          "Designing materials for recycling from the start"
        ]
      }
    ]
  },
  {
    "id": "genomics",
    "code": "F37",
    "name": "Genomics",
    "area": "Mathematics & natural sciences",
    "src": [
      [
        "bioRxiv",
        "https://www.biorxiv.org"
      ],
      [
        "medRxiv",
        "https://www.medrxiv.org"
      ]
    ],
    "short": "Reading, comparing and editing whole genomes to understand life and disease.",
    "why": "Sequencing is now cheap enough for population-scale studies, and CRISPR therapies have reached the clinic.",
    "levels": [
      {
        "c": [
          "DNA, RNA and protein",
          "Mendelian genetics",
          "Gene expression basics",
          "PCR and sequencing principles",
          "Intro to bioinformatics"
        ],
        "s": "NCBI BLAST, UCSC Genome Browser, Ensembl, R",
        "r": [
          [
            "Molecular Biology of the Cell",
            "Alberts et al. · 7th ed.",
            ""
          ],
          [
            "Genetics: From Genes to Genomes",
            "Hartwell et al. · 7th ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 7.01x Fundamentals of Biology",
            ""
          ]
        ]
      },
      {
        "c": [
          "Next-generation sequencing workflows",
          "Read alignment and variant calling",
          "RNA-seq and differential expression",
          "Population genetics",
          "Gene regulation and epigenetics"
        ],
        "s": "BWA, SAMtools, GATK, DESeq2, Bioconductor",
        "r": [
          [
            "Bioinformatics Data Skills",
            "Buffalo · 2015",
            ""
          ],
          [
            "Principles of Population Genetics",
            "Hartl & Clark · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Genome-wide association studies",
          "Single-cell genomics",
          "Chromatin and 3D genome",
          "CRISPR screens",
          "Metagenomics and the microbiome"
        ],
        "s": "PLINK, Seurat, Scanpy, Nextflow, QIIME 2",
        "r": [
          [
            "Genome-wide association studies",
            "Uffelmann et al. · 2021",
            ""
          ],
          [
            "Molecular Population Genetics",
            "Hahn · 2018",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Telomere-to-telomere and pangenome references",
          "DNA language models",
          "Base and prime editing",
          "Spatial transcriptomics"
        ],
        "s": "minimap2, hifiasm, PyTorch, Scanpy, Squidpy",
        "r": [
          [
            "The complete sequence of a human genome",
            "Nurk et al. · 2022",
            "doi:10.1126/science.abj6987"
          ],
          [
            "A draft human pangenome reference",
            "Liao et al. · 2023",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How non-coding DNA controls genes",
          "Making genomic medicine work for all ancestries",
          "Safe and precise gene editing in patients"
        ]
      }
    ]
  },
  {
    "id": "ecology-and-evolution",
    "code": "F38",
    "name": "Ecology & evolution",
    "area": "Mathematics & natural sciences",
    "src": [
      [
        "bioRxiv",
        "https://www.biorxiv.org"
      ],
      [
        "EcoEvoRxiv",
        "https://ecoevorxiv.org"
      ]
    ],
    "short": "How living things interact with each other and change over time.",
    "why": "Biodiversity is falling fast, and ecology and evolution give the tools to measure loss and guide conservation.",
    "levels": [
      {
        "c": [
          "Natural selection and adaptation",
          "Population growth models",
          "Species interactions",
          "Ecosystems and energy flow",
          "Field sampling basics"
        ],
        "s": "R, Excel, iNaturalist, GPS units",
        "r": [
          [
            "Ecology: From Individuals to Ecosystems",
            "Begon, Townsend & Harper · 4th ed.",
            ""
          ],
          [
            "Evolution",
            "Futuyma & Kirkpatrick · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Population and community ecology",
          "Quantitative genetics",
          "Behavioural ecology",
          "Conservation biology",
          "Species distribution models"
        ],
        "s": "R, vegan, lme4, QGIS, MaxEnt",
        "r": [
          [
            "An Introduction to Behavioural Ecology",
            "Davies, Krebs & West · 4th ed.",
            ""
          ],
          [
            "A Primer of Ecology",
            "Gotelli · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Phylogenetic inference",
          "Coalescent theory",
          "Macroecology and biodiversity patterns",
          "Mixed and hierarchical models",
          "Eco-evolutionary dynamics"
        ],
        "s": "RevBayes, BEAST 2, IQ-TREE, Stan, ape",
        "r": [
          [
            "Inferring Phylogenies",
            "Felsenstein · 2004",
            ""
          ],
          [
            "Statistical Rethinking",
            "McElreath · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Environmental DNA monitoring",
          "Biodiversity change and insect declines",
          "Climate-driven range shifts",
          "AI for camera traps and bioacoustics"
        ],
        "s": "R, Python, MegaDetector, BirdNET, GBIF",
        "r": [
          [
            "Meta-analysis reveals declines in terrestrial but increases in freshwater insect abundances",
            "van Klink et al. · 2020",
            ""
          ],
          [
            "The Economics of Biodiversity: The Dasgupta Review",
            "Dasgupta · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How fast species can adapt to warming",
          "Which conservation actions work best",
          "How to monitor biodiversity everywhere cheaply"
        ]
      }
    ]
  },
  {
    "id": "public-health",
    "code": "F39",
    "name": "Public health",
    "area": "Mathematics & natural sciences",
    "src": [
      [
        "medRxiv",
        "https://www.medrxiv.org"
      ]
    ],
    "short": "Protecting and improving the health of whole populations.",
    "why": "Pandemics, ageing populations, climate and widening health gaps make population-level evidence central to policy.",
    "levels": [
      {
        "c": [
          "Measures of disease frequency",
          "Study designs",
          "Determinants of health",
          "Basic biostatistics",
          "Health systems overview"
        ],
        "s": "R, Excel, Epi Info, WHO data portal",
        "r": [
          [
            "Gordis Epidemiology",
            "Celentano & Szklo · 6th ed.",
            ""
          ],
          [
            "Essentials of Global Health",
            "Skolnik · 4th ed.",
            ""
          ]
        ],
        "k": [
          [
            "Harvard PH207x Health in Numbers",
            ""
          ]
        ]
      },
      {
        "c": [
          "Confounding and bias",
          "Regression for health data",
          "Infectious disease epidemiology",
          "Environmental and occupational health",
          "Health policy and economics"
        ],
        "s": "R, Stata, SAS, tidyverse, DHIS2",
        "r": [
          [
            "Modern Epidemiology",
            "Lash, VanderWeele, Haneuse & Rothman · 4th ed.",
            ""
          ],
          [
            "Infectious Diseases of Humans",
            "Anderson & May · 1991",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Causal inference with observational data",
          "Survival and longitudinal analysis",
          "Transmission modelling",
          "Health equity and social epidemiology",
          "Programme evaluation"
        ],
        "s": "R, Stan, survival, EpiModel, Python",
        "r": [
          [
            "Causal Inference: What If",
            "Hernán & Robins · 2020",
            "https://www.hsph.harvard.edu/miguel-hernan/causal-inference-book/"
          ],
          [
            "Modeling Infectious Diseases in Humans and Animals",
            "Keeling & Rohani · 2008",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Pandemic preparedness and nowcasting",
          "Climate and health",
          "Target trial emulation",
          "Digital and wastewater surveillance"
        ],
        "s": "R, EpiNow2, Stan, Python",
        "r": [
          [
            "Estimating the effects of non-pharmaceutical interventions on COVID-19 in Europe",
            "Flaxman et al. · 2020",
            ""
          ],
          [
            "Global burden of 369 diseases and injuries in 204 countries and territories, 1990–2019",
            "GBD 2019 Diseases and Injuries Collaborators · 2020",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Detecting the next pandemic early",
          "Closing gaps in life expectancy",
          "Measuring the health toll of heat and pollution"
        ]
      }
    ]
  },
  {
    "id": "climate-science",
    "code": "F40",
    "name": "Climate science",
    "area": "Mathematics & natural sciences",
    "arxiv": [
      "physics.ao-ph"
    ],
    "short": "How the climate system works, changes and responds to human activity.",
    "why": "Warming is accelerating and extremes are rising, so societies need sharper projections and faster weather forecasts.",
    "levels": [
      {
        "c": [
          "Earth's energy balance",
          "Greenhouse effect",
          "Atmospheric and ocean circulation",
          "Carbon cycle basics",
          "Weather versus climate"
        ],
        "s": "Python, Excel, NOAA data, Panoply",
        "r": [
          [
            "Global Physical Climatology",
            "Hartmann · 2nd ed.",
            ""
          ],
          [
            "Principles of Planetary Climate",
            "Pierrehumbert · 2010",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Atmospheric dynamics",
          "Radiative transfer",
          "Climate feedbacks and sensitivity",
          "Paleoclimate records",
          "Climate data analysis"
        ],
        "s": "Python, xarray, Cartopy, NCO, CDO",
        "r": [
          [
            "An Introduction to Dynamic Meteorology",
            "Holton & Hakim · 5th ed.",
            ""
          ],
          [
            "Atmospheric Science: An Introductory Survey",
            "Wallace & Hobbs · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "General circulation models",
          "Earth system and carbon cycle modelling",
          "Detection and attribution",
          "Extreme value statistics",
          "Ensemble projections"
        ],
        "s": "CESM, CMIP6, ESMValTool, Fortran, Dask",
        "r": [
          [
            "Atmospheric and Oceanic Fluid Dynamics",
            "Vallis · 2nd ed.",
            ""
          ],
          [
            "Climate Change 2021: The Physical Science Basis",
            "IPCC AR6 WG1 · 2021",
            "https://www.ipcc.ch/report/ar6/wg1/"
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Machine-learning weather prediction",
          "Km-scale climate models",
          "Extreme event attribution",
          "Tipping points"
        ],
        "s": "JAX, PyTorch, WeatherBench 2, ERA5, xarray",
        "r": [
          [
            "Learning skillful medium-range global weather forecasting",
            "Lam et al. · 2023",
            "arxiv:2212.12794"
          ],
          [
            "Accurate medium-range global weather forecasting with 3D neural networks",
            "Bi et al. · 2023",
            "arxiv:2211.02556"
          ]
        ],
        "k": [],
        "o": [
          "How sensitive is climate to CO2, exactly",
          "Can AI models project long-term climate",
          "Which tipping points are near"
        ]
      }
    ]
  },
  {
    "id": "earth-science",
    "code": "F41",
    "name": "Earth science",
    "area": "Mathematics & natural sciences",
    "src": [
      [
        "EarthArXiv",
        "https://eartharxiv.org"
      ],
      [
        "ESSOAr",
        "https://essopenarchive.org"
      ]
    ],
    "short": "The solid Earth, its water, and the processes that shape the planet.",
    "why": "Earthquakes, eruptions, water scarcity and the hunt for critical minerals all depend on understanding Earth's interior and surface.",
    "levels": [
      {
        "c": [
          "Minerals and rocks",
          "Plate tectonics",
          "Geologic time and stratigraphy",
          "Surface processes",
          "Map reading and fieldwork"
        ],
        "s": "QGIS, Google Earth, hand lens, Brunton compass",
        "r": [
          [
            "Earth: An Introduction to Physical Geology",
            "Tarbuck & Lutgens · 13th ed.",
            ""
          ],
          [
            "Understanding Earth",
            "Grotzinger & Jordan · 7th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Structural geology",
          "Seismic waves and earthquakes",
          "Hydrology and groundwater",
          "Geochemistry basics",
          "Remote sensing"
        ],
        "s": "ArcGIS, QGIS, ObsPy, Google Earth Engine, MODFLOW",
        "r": [
          [
            "An Introduction to Seismology, Earthquakes, and Earth Structure",
            "Stein & Wysession · 2003",
            ""
          ],
          [
            "Physical Hydrology",
            "Dingman · 3rd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Geodynamics",
          "Seismic imaging and inversion",
          "Isotope geochemistry",
          "Volcanology and magma dynamics",
          "InSAR and geodesy"
        ],
        "s": "ObsPy, SPECFEM3D, GMT, ASPECT, GMTSAR",
        "r": [
          [
            "Geodynamics",
            "Turcotte & Schubert · 3rd ed.",
            ""
          ],
          [
            "Quantitative Seismology",
            "Aki & Richards · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Machine learning for earthquake detection",
          "Earth observation foundation models",
          "Critical mineral exploration",
          "Volcano and hazard early warning"
        ],
        "s": "PyTorch, SeisBench, Google Earth Engine, TorchGeo",
        "r": [
          [
            "Earthquake transformer: an attentive deep-learning model for simultaneous earthquake detection and phase picking",
            "Mousavi et al. · 2020",
            ""
          ],
          [
            "Foundation Models for Generalist Geospatial Artificial Intelligence",
            "Jakubik et al. · 2023",
            "arxiv:2310.18660"
          ]
        ],
        "k": [],
        "o": [
          "Can earthquakes be forecast usefully",
          "Where to find minerals for the energy transition",
          "How groundwater will change in a warmer world"
        ]
      }
    ]
  },
  {
    "id": "oceanography",
    "code": "F42",
    "name": "Oceanography",
    "area": "Mathematics & natural sciences",
    "src": [
      [
        "ESSOAr",
        "https://essopenarchive.org"
      ],
      [
        "EarthArXiv",
        "https://eartharxiv.org"
      ]
    ],
    "short": "The physics, chemistry and life of the world's oceans.",
    "why": "The ocean stores most of the extra heat and much of the carbon from human activity, and its circulation and ecosystems are changing.",
    "levels": [
      {
        "c": [
          "Ocean basins and seawater properties",
          "Currents and tides",
          "Marine ecosystems",
          "Ocean-atmosphere coupling",
          "Coastal processes"
        ],
        "s": "Python, Excel, Ocean Data View, NOAA data",
        "r": [
          [
            "Essentials of Oceanography",
            "Trujillo & Thurman · 13th ed.",
            ""
          ],
          [
            "Introduction to Physical Oceanography",
            "Stewart · 2008",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Geophysical fluid dynamics basics",
          "Ocean carbonate chemistry",
          "Plankton and marine food webs",
          "Estuaries and coastal systems",
          "Ocean observing: CTD, Argo, satellites"
        ],
        "s": "Python, xarray, GSW-Python, Ocean Data View, MATLAB",
        "r": [
          [
            "Descriptive Physical Oceanography",
            "Talley, Pickard, Emery & Swift · 6th ed.",
            ""
          ],
          [
            "Ocean Biogeochemical Dynamics",
            "Sarmiento & Gruber · 2006",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Ocean circulation theory",
          "Mesoscale eddies and turbulence",
          "Polar oceans and sea ice",
          "Marine biogeochemical modelling",
          "Data assimilation"
        ],
        "s": "MITgcm, NEMO, ROMS, MOM6, Argo",
        "r": [
          [
            "Atmospheric and Oceanic Fluid Dynamics",
            "Vallis · 2nd ed.",
            ""
          ],
          [
            "Ocean Circulation Theory",
            "Pedlosky · 1996",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "AMOC stability",
          "Marine heatwaves",
          "Ocean carbon removal",
          "Antarctic ice-ocean interaction"
        ],
        "s": "Python, MOM6, Oceananigans.jl, Argo, xarray",
        "r": [
          [
            "Warning of a forthcoming collapse of the Atlantic meridional overturning circulation",
            "Ditlevsen & Ditlevsen · 2023",
            ""
          ],
          [
            "Physics-based early warning signal shows that AMOC is on tipping course",
            "van Westen, Kliphuis & Dijkstra · 2024",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Will the Atlantic overturning collapse",
          "How much carbon can the ocean safely absorb",
          "How fast Antarctic ice will melt from below"
        ]
      }
    ]
  },
  {
    "id": "electrical-engineering",
    "code": "F43",
    "name": "Electrical engineering",
    "area": "Engineering",
    "arxiv": [
      "eess.SY",
      "eess.SP",
      "physics.optics"
    ],
    "short": "Circuits, power, control and communication hardware that runs modern technology.",
    "why": "Electrification, renewable grids, electric vehicles and AI hardware all depend on better power conversion, control and wireless links.",
    "levels": [
      {
        "c": [
          "Circuit laws: Ohm, Kirchhoff, Thevenin",
          "RC, RL and RLC transients",
          "Op-amps and diodes",
          "Digital logic and microcontrollers",
          "Phasors and AC power"
        ],
        "s": "LTspice, MATLAB, Arduino, Tinkercad Circuits",
        "r": [
          [
            "The Art of Electronics",
            "Horowitz & Hill · 3rd ed.",
            ""
          ],
          [
            "Microelectronic Circuits",
            "Sedra & Smith · 8th ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 6.002 Circuits and Electronics",
            ""
          ]
        ]
      },
      {
        "c": [
          "Switched-mode power converters",
          "Feedback control and stability",
          "Embedded systems and real-time code",
          "Transmission lines and RF basics",
          "Analog filter design"
        ],
        "s": "MATLAB, Simulink, PLECS, KiCad, STM32CubeIDE, FreeRTOS",
        "r": [
          [
            "Fundamentals of Power Electronics",
            "Erickson & Maksimovic · 3rd ed.",
            ""
          ],
          [
            "Feedback Control of Dynamic Systems",
            "Franklin, Powell & Emami-Naeini · 8th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Nonlinear and robust control",
          "Microwave circuits and antennas",
          "Wireless communication theory",
          "Photonic devices and waveguides",
          "Model predictive control"
        ],
        "s": "MATLAB, Simulink, CasADi, Keysight ADS, ANSYS HFSS, Lumerical",
        "r": [
          [
            "Nonlinear Systems",
            "Khalil · 3rd ed.",
            ""
          ],
          [
            "Microwave Engineering",
            "Pozar · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Wide-bandgap (GaN, SiC) power electronics",
          "Learning-based control",
          "6G and integrated sensing and communication",
          "Silicon photonics for AI data centres"
        ],
        "s": "Python, PyTorch, MATLAB, Sionna, GNU Radio",
        "r": [
          [
            "A Vision of 6G Wireless Systems: Applications, Trends, Technologies, and Open Research Problems",
            "Saad, Bennis & Chen · 2020",
            "arxiv:1902.10265"
          ],
          [
            "Learning-Based Model Predictive Control: Toward Safe Learning in Control",
            "Hewing, Wabersich, Menner & Zeilinger · 2020",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How to make learned controllers provably safe",
          "How to power AI data centres efficiently",
          "Which radio bands and waveforms 6G should use"
        ]
      }
    ]
  },
  {
    "id": "signal-processing",
    "code": "F44",
    "name": "Signal processing",
    "area": "Engineering",
    "arxiv": [
      "eess.SP",
      "eess.IV",
      "eess.AS"
    ],
    "short": "Extracting, transforming and transmitting information carried by signals.",
    "why": "Every phone, radar, scanner and microphone relies on signal processing, and it now blends classical models with deep learning.",
    "levels": [
      {
        "c": [
          "Continuous and discrete signals",
          "Convolution and LTI systems",
          "Fourier series and transforms",
          "Sampling and aliasing",
          "Z-transform"
        ],
        "s": "MATLAB, Python, NumPy, SciPy, Audacity",
        "r": [
          [
            "Signals and Systems",
            "Oppenheim & Willsky · 2nd ed.",
            ""
          ],
          [
            "Think DSP",
            "Downey · 2016",
            "https://greenteapress.com/wp/think-dsp/"
          ]
        ],
        "k": [
          [
            "MIT 6.003 Signals and Systems",
            ""
          ]
        ]
      },
      {
        "c": [
          "FIR and IIR filter design",
          "FFT and spectral analysis",
          "Digital modulation and detection",
          "2D image filtering",
          "Kalman filtering"
        ],
        "s": "MATLAB, Signal Processing Toolbox, Python, SciPy, OpenCV, GNU Radio",
        "r": [
          [
            "Discrete-Time Signal Processing",
            "Oppenheim & Schafer · 3rd ed.",
            ""
          ],
          [
            "Digital Image Processing",
            "Gonzalez & Woods · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Statistical estimation and detection",
          "Sparse representations and compressed sensing",
          "Array processing and beamforming",
          "Radar waveforms and Doppler processing",
          "Multi-sensor fusion"
        ],
        "s": "MATLAB, CVX, Python, PyTorch, ROS",
        "r": [
          [
            "Fundamentals of Statistical Signal Processing: Estimation Theory",
            "Kay · 1993",
            ""
          ],
          [
            "Compressed Sensing",
            "Donoho · 2006",
            "doi:10.1109/TIT.2006.871582"
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Algorithm unrolling",
          "Model-based deep learning",
          "Graph signal processing",
          "Neural audio codecs and speech enhancement"
        ],
        "s": "Python, PyTorch, JAX, torchaudio, Sionna",
        "r": [
          [
            "Algorithm Unrolling: Interpretable, Efficient Deep Learning for Signal and Image Processing",
            "Monga, Li & Eldar · 2021",
            "arxiv:1912.10557"
          ],
          [
            "Model-Based Deep Learning",
            "Shlezinger, Whang, Eldar & Dimakis · 2023",
            "arxiv:2012.08405"
          ]
        ],
        "k": [],
        "o": [
          "When to trust a learned model over a physical one",
          "How to process signals on tiny low-power devices",
          "How to fuse many cheap sensors reliably"
        ]
      }
    ]
  },
  {
    "id": "semiconductors",
    "code": "F45",
    "name": "Semiconductors",
    "area": "Engineering",
    "arxiv": [
      "cond-mat.mes-hall",
      "physics.app-ph",
      "cs.AR"
    ],
    "short": "Physics, design and manufacture of transistors, chips and memory.",
    "why": "Chips are the bottleneck for AI and a strategic industry, and progress now relies on new transistors, packaging and design automation.",
    "levels": [
      {
        "c": [
          "Band structure and doping",
          "PN junctions and diodes",
          "MOSFET operation",
          "Boolean logic and gates",
          "Basic CMOS inverter"
        ],
        "s": "LTspice, Logisim, MATLAB, Python",
        "r": [
          [
            "Semiconductor Device Fundamentals",
            "Pierret · 1996",
            ""
          ],
          [
            "Microelectronic Circuits",
            "Sedra & Smith · 8th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "CMOS digital design and timing",
          "Analog amplifier design",
          "Lithography, etching and deposition",
          "HDL and synthesis",
          "SRAM, DRAM and flash basics"
        ],
        "s": "Verilog, SystemVerilog, Cadence Virtuoso, Synopsys Design Compiler, Yosys, Magic VLSI",
        "r": [
          [
            "CMOS VLSI Design",
            "Weste & Harris · 4th ed.",
            ""
          ],
          [
            "Design of Analog CMOS Integrated Circuits",
            "Razavi · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Advanced device physics and scaling",
          "FinFET and gate-all-around transistors",
          "Physical design: placement and routing",
          "Process integration and yield",
          "TCAD simulation"
        ],
        "s": "Sentaurus TCAD, Cadence Innovus, OpenROAD, SkyWater SKY130 PDK, Synopsys PrimeTime",
        "r": [
          [
            "Physics of Semiconductor Devices",
            "Sze & Ng · 3rd ed.",
            ""
          ],
          [
            "Silicon VLSI Technology",
            "Plummer, Deal & Griffin · 2000",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Chiplets and 3D advanced packaging",
          "In-memory and analog AI compute",
          "Machine learning for EDA",
          "2D materials and CFET transistors"
        ],
        "s": "OpenROAD, Python, PyTorch, Cadence, Synopsys",
        "r": [
          [
            "A graph placement methodology for fast chip design",
            "Mirhoseini et al. · 2021",
            "doi:10.1038/s41586-021-03544-w"
          ],
          [
            "Memory devices and applications for in-memory computing",
            "Sebastian et al. · 2020",
            "doi:10.1038/s41565-020-0655-z"
          ]
        ],
        "k": [],
        "o": [
          "What replaces silicon transistor scaling",
          "How to cool dense stacked chips",
          "Can AI design chips end to end"
        ]
      }
    ]
  },
  {
    "id": "mechanical-engineering",
    "code": "F46",
    "name": "Mechanical engineering",
    "area": "Engineering",
    "arxiv": [
      "physics.flu-dyn",
      "physics.app-ph",
      "cs.RO"
    ],
    "short": "Designing machines and systems using mechanics, heat and materials.",
    "why": "Clean energy, robotics and advanced manufacturing all need better machines, and simulation plus AI is changing how they are designed.",
    "levels": [
      {
        "c": [
          "Statics and free-body diagrams",
          "Dynamics of particles and rigid bodies",
          "Laws of thermodynamics",
          "Stress, strain and material properties",
          "Engineering drawing and CAD"
        ],
        "s": "SolidWorks, Fusion 360, MATLAB, Excel",
        "r": [
          [
            "Thermodynamics: An Engineering Approach",
            "Çengel & Boles · 9th ed.",
            ""
          ],
          [
            "Mechanics of Materials",
            "Hibbeler · 10th ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 2.001 Mechanics and Materials I",
            ""
          ]
        ]
      },
      {
        "c": [
          "Fluid flow and boundary layers",
          "Heat transfer",
          "Machine element design",
          "Finite element analysis",
          "Manufacturing processes"
        ],
        "s": "ANSYS Mechanical, ANSYS Fluent, SolidWorks Simulation, MATLAB, Simulink",
        "r": [
          [
            "Fluid Mechanics",
            "White · 9th ed.",
            ""
          ],
          [
            "Shigley's Mechanical Engineering Design",
            "Budynas & Nisbett · 11th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Continuum mechanics",
          "Turbulence and CFD",
          "Nonlinear finite elements",
          "Mechatronics and control",
          "Additive manufacturing processes"
        ],
        "s": "OpenFOAM, ABAQUS, COMSOL, LS-DYNA, ROS, MATLAB",
        "r": [
          [
            "Turbulent Flows",
            "Pope · 2000",
            ""
          ],
          [
            "Additive Manufacturing Technologies",
            "Gibson, Rosen & Stucker · 3rd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Physics-informed machine learning",
          "Machine learning for fluid mechanics",
          "Generative and topology-optimised design",
          "Metal additive manufacturing quality"
        ],
        "s": "Python, PyTorch, DeepXDE, OpenFOAM, nTop",
        "r": [
          [
            "Machine Learning for Fluid Mechanics",
            "Brunton, Noack & Koumoutsakos · 2020",
            "arxiv:1905.11075"
          ],
          [
            "Physics-informed machine learning",
            "Karniadakis et al. · 2021",
            "doi:10.1038/s42254-021-00314-5"
          ]
        ],
        "k": [],
        "o": [
          "Can surrogate models replace costly simulations",
          "How to certify 3D-printed metal parts",
          "How to make machines repairable and recyclable"
        ]
      }
    ]
  },
  {
    "id": "civil-engineering",
    "code": "F47",
    "name": "Civil engineering",
    "area": "Engineering",
    "src": [
      [
        "engrXiv",
        "https://engrxiv.org"
      ]
    ],
    "short": "Designing and maintaining structures, transport, water and ground systems.",
    "why": "Ageing infrastructure, climate risk and the carbon cost of concrete make civil engineering central to safe, low-carbon cities.",
    "levels": [
      {
        "c": [
          "Statics and structural loads",
          "Strength of materials",
          "Surveying and mapping",
          "Soil properties",
          "Hydraulics basics"
        ],
        "s": "AutoCAD, Excel, MATLAB, QGIS",
        "r": [
          [
            "Structural Analysis",
            "Hibbeler · 10th ed.",
            ""
          ],
          [
            "Principles of Geotechnical Engineering",
            "Das & Sobhan · 9th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Reinforced concrete and steel design",
          "Foundation design",
          "Traffic flow and highway design",
          "Hydrology and open-channel flow",
          "Construction planning and cost"
        ],
        "s": "SAP2000, ETABS, Revit, Civil 3D, HEC-RAS, Primavera P6",
        "r": [
          [
            "Principles of Highway Engineering and Traffic Analysis",
            "Mannering & Washburn · 7th ed.",
            ""
          ],
          [
            "Applied Hydrology",
            "Chow, Maidment & Mays · 1988",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Structural dynamics and earthquake engineering",
          "Nonlinear finite element analysis",
          "Soil mechanics and slope stability",
          "Network models for transport",
          "Reliability and risk analysis"
        ],
        "s": "OpenSees, ABAQUS, PLAXIS, SUMO, Python, MATLAB",
        "r": [
          [
            "Dynamics of Structures",
            "Chopra · 5th ed.",
            ""
          ],
          [
            "Concrete: Microstructure, Properties, and Materials",
            "Mehta & Monteiro · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Low-carbon cement and concrete",
          "Structural health monitoring with sensors and AI",
          "Digital twins of infrastructure",
          "Climate-resilient water systems"
        ],
        "s": "Python, PyTorch, OpenSees, Revit, BIM 360",
        "r": [
          [
            "Eco-efficient cements: Potential economically viable solutions for a low-CO2 cement-based materials industry",
            "Scrivener, John & Gartner · 2018",
            ""
          ],
          [
            "Physics-informed neural networks",
            "Raissi, Perdikaris & Karniadakis · 2019",
            "doi:10.1016/j.jcp.2018.10.045"
          ]
        ],
        "k": [],
        "o": [
          "How to cut concrete emissions at scale",
          "How to predict failures in old bridges",
          "How to design for unknown future floods"
        ]
      }
    ]
  },
  {
    "id": "aerospace",
    "code": "F48",
    "name": "Aerospace engineering",
    "area": "Engineering",
    "arxiv": [
      "physics.flu-dyn",
      "eess.SY",
      "astro-ph.IM"
    ],
    "short": "Designing aircraft and spacecraft that fly, navigate and survive.",
    "why": "Reusable rockets, satellite constellations and low-carbon aviation are reshaping the field and need new designs and autonomy.",
    "levels": [
      {
        "c": [
          "Atmosphere and lift and drag",
          "Aircraft performance",
          "Newtonian dynamics",
          "Kepler's laws",
          "Basic thermodynamics"
        ],
        "s": "MATLAB, Python, XFLR5, OpenVSP",
        "r": [
          [
            "Introduction to Flight",
            "Anderson · 9th ed.",
            ""
          ],
          [
            "Orbital Mechanics for Engineering Students",
            "Curtis · 4th ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 16.00 Introduction to Aerospace and Design",
            ""
          ]
        ]
      },
      {
        "c": [
          "Compressible and incompressible aerodynamics",
          "Gas turbines and rockets",
          "Flight stability and control",
          "Orbital manoeuvres",
          "Aerospace structures"
        ],
        "s": "MATLAB, Simulink, XFOIL, ANSYS Fluent, GMAT, NASA CEA",
        "r": [
          [
            "Fundamentals of Aerodynamics",
            "Anderson · 6th ed.",
            ""
          ],
          [
            "Rocket Propulsion Elements",
            "Sutton & Biblarz · 9th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Computational fluid dynamics",
          "Guidance, navigation and Kalman filters",
          "Trajectory optimisation",
          "Spacecraft attitude control",
          "Space mission design"
        ],
        "s": "SU2, OpenFOAM, STK, Basilisk, CasADi, MATLAB",
        "r": [
          [
            "Fundamentals of Astrodynamics and Applications",
            "Vallado · 4th ed.",
            ""
          ],
          [
            "Space Mission Analysis and Design",
            "Wertz & Larson · 3rd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Convex optimisation for powered landing",
          "Learning-based flight autonomy",
          "Hydrogen and electric aircraft",
          "Space traffic and debris management"
        ],
        "s": "Python, PyTorch, CVXPY, Basilisk, PX4",
        "r": [
          [
            "Convex Optimization for Trajectory Generation",
            "Malyuta et al. · 2022",
            ""
          ],
          [
            "Champion-level drone racing using deep reinforcement learning",
            "Kaufmann et al. · 2023",
            "doi:10.1038/s41586-023-06419-4"
          ]
        ],
        "k": [],
        "o": [
          "How to make flight carbon-neutral",
          "How to keep crowded orbits safe",
          "How to certify autonomous flight software"
        ]
      }
    ]
  },
  {
    "id": "energy-systems",
    "code": "F49",
    "name": "Energy systems",
    "area": "Engineering",
    "arxiv": [
      "eess.SY",
      "physics.soc-ph",
      "physics.app-ph"
    ],
    "short": "Producing, storing and delivering energy cleanly, reliably and affordably.",
    "why": "Decarbonising power, transport and industry is the central engineering challenge of this decade, and grids must absorb variable renewables.",
    "levels": [
      {
        "c": [
          "Energy, power and efficiency",
          "Electricity basics and AC power",
          "Solar and wind resources",
          "Fossil, nuclear and renewable mix",
          "Carbon emissions accounting"
        ],
        "s": "Excel, Python, PVWatts, MATLAB",
        "r": [
          [
            "Sustainable Energy - Without the Hot Air",
            "MacKay · 2009",
            "https://www.withouthotair.com"
          ],
          [
            "Renewable and Efficient Electric Power Systems",
            "Masters · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Power flow analysis",
          "Battery and storage technologies",
          "Photovoltaic and wind system design",
          "Levelised cost of energy",
          "Electricity markets basics"
        ],
        "s": "MATPOWER, pandapower, PowerWorld, SAM, HOMER",
        "r": [
          [
            "Power System Analysis and Design",
            "Glover, Overbye & Sarma · 6th ed.",
            ""
          ],
          [
            "Introduction to Nuclear Engineering",
            "Lamarsh & Baratta · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Power system stability and control",
          "Optimal power flow and unit commitment",
          "Capacity expansion modelling",
          "Electrochemistry of storage and electrolysis",
          "Energy economics and policy"
        ],
        "s": "PyPSA, PLEXOS, GAMS, Pyomo, PSS/E, PowerFactory",
        "r": [
          [
            "Power System Stability and Control",
            "Kundur · 1994",
            ""
          ],
          [
            "Energy Storage",
            "Huggins · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Net-zero system planning",
          "Grid-forming inverters",
          "Green hydrogen and long-duration storage",
          "Machine learning for grids"
        ],
        "s": "PyPSA, Python, PyTorch, GridLAB-D",
        "r": [
          [
            "Net-zero emissions energy systems",
            "Davis et al. · 2018",
            "doi:10.1126/science.aas9793"
          ],
          [
            "Tackling Climate Change with Machine Learning",
            "Rolnick et al. · 2022",
            "arxiv:1906.05433"
          ]
        ],
        "k": [],
        "o": [
          "How to keep grids stable with few spinning generators",
          "Which storage covers weeks without wind",
          "How to decarbonise heavy industry cheaply"
        ]
      }
    ]
  },
  {
    "id": "biomedical-engineering",
    "code": "F50",
    "name": "Biomedical engineering",
    "area": "Engineering",
    "arxiv": [
      "physics.med-ph",
      "eess.IV",
      "q-bio.TO"
    ],
    "short": "Engineering tools that diagnose, monitor and treat the human body.",
    "why": "Brain-computer interfaces, AI imaging and wearable sensors are moving from labs to clinics and need safe, validated engineering.",
    "levels": [
      {
        "c": [
          "Human physiology for engineers",
          "Biomechanics basics",
          "Bioelectric signals",
          "Cell and tissue biology",
          "Medical device safety"
        ],
        "s": "MATLAB, Python, Arduino, Excel",
        "r": [
          [
            "Introduction to Biomedical Engineering",
            "Enderle & Bronzino · 3rd ed.",
            ""
          ],
          [
            "Medical Instrumentation: Application and Design",
            "Webster · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Biomaterials and host response",
          "Biomedical instrumentation and sensors",
          "Medical imaging physics",
          "Biosignal processing",
          "Design controls and regulation"
        ],
        "s": "MATLAB, LabVIEW, SolidWorks, 3D Slicer, COMSOL",
        "r": [
          [
            "Biomaterials Science",
            "Ratner, Hoffman, Schoen & Lemons · 4th ed.",
            ""
          ],
          [
            "Medical Imaging Signals and Systems",
            "Prince & Links · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Tissue engineering and scaffolds",
          "Image reconstruction",
          "Neural recording and stimulation",
          "Computational physiology",
          "Clinical trial design for devices"
        ],
        "s": "Python, PyTorch, MONAI, FEBio, NEURON, ITK",
        "r": [
          [
            "Principles of Tissue Engineering",
            "Lanza, Langer & Vacanti · 5th ed.",
            ""
          ],
          [
            "Foundations of Medical Imaging",
            "Cho, Jones & Singh · 1993",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Speech and motor brain-computer interfaces",
          "Foundation models for medical imaging",
          "Soft and wireless wearables",
          "Organoids and organ-on-chip"
        ],
        "s": "Python, PyTorch, MONAI, MNE-Python, nnU-Net",
        "r": [
          [
            "A high-performance speech neuroprosthesis",
            "Willett et al. · 2023",
            "doi:10.1038/s41586-023-06377-x"
          ],
          [
            "A high-performance neuroprosthesis for speech decoding and avatar control",
            "Metzger et al. · 2023",
            "doi:10.1038/s41586-023-06443-4"
          ]
        ],
        "k": [],
        "o": [
          "How long can brain implants last safely",
          "Can medical AI generalise across hospitals",
          "How to grow functional replacement tissue"
        ]
      }
    ]
  },
  {
    "id": "chemical-engineering",
    "code": "F51",
    "name": "Chemical engineering",
    "area": "Engineering",
    "src": [
      [
        "ChemRxiv",
        "https://chemrxiv.org"
      ],
      [
        "engrXiv",
        "https://engrxiv.org"
      ]
    ],
    "short": "Turning raw materials into products through safe, efficient chemical processes.",
    "why": "Making fuels, plastics, fertiliser and medicines without fossil carbon requires redesigning chemical processes from the ground up.",
    "levels": [
      {
        "c": [
          "Material and energy balances",
          "Chemical thermodynamics",
          "Units and process flow diagrams",
          "Fluid flow basics",
          "Lab and process safety"
        ],
        "s": "Excel, MATLAB, Python, DWSIM",
        "r": [
          [
            "Elementary Principles of Chemical Processes",
            "Felder, Rousseau & Bullard · 4th ed.",
            ""
          ],
          [
            "Introduction to Chemical Engineering Thermodynamics",
            "Smith, Van Ness & Abbott · 8th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Reactor design and kinetics",
          "Heat and mass transfer",
          "Distillation and absorption",
          "Process control",
          "Process economics"
        ],
        "s": "Aspen Plus, Aspen HYSYS, MATLAB, Simulink, COMSOL",
        "r": [
          [
            "Elements of Chemical Reaction Engineering",
            "Fogler · 6th ed.",
            ""
          ],
          [
            "Separation Process Principles",
            "Seader, Henley & Roper · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Transport phenomena",
          "Catalysis and reaction mechanisms",
          "Process synthesis and optimisation",
          "Bioprocess engineering",
          "Molecular thermodynamics"
        ],
        "s": "Pyomo, GAMS, gPROMS, COMSOL, Cantera, OpenFOAM",
        "r": [
          [
            "Transport Phenomena",
            "Bird, Stewart & Lightfoot · 2nd ed.",
            ""
          ],
          [
            "Product and Process Design Principles",
            "Seider et al. · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Electrified chemical processes",
          "Self-driving laboratories",
          "CO2 capture and conversion",
          "Machine learning for molecules and catalysts"
        ],
        "s": "Python, PyTorch, RDKit, Pyomo, Aspen Plus",
        "r": [
          [
            "The rise of self-driving labs in chemical and materials sciences",
            "Abolhasani & Kumacheva · 2023",
            ""
          ],
          [
            "Machine learning for molecular and materials science",
            "Butler et al. · 2018",
            "doi:10.1038/s41586-018-0337-2"
          ]
        ],
        "k": [],
        "o": [
          "How to make chemicals with renewable electricity",
          "Can captured CO2 become cheap feedstock",
          "How to scale lab discoveries faster"
        ]
      }
    ]
  },
  {
    "id": "finance",
    "code": "F52",
    "name": "Finance",
    "area": "Social sciences",
    "arxiv": [
      "q-fin.GN",
      "q-fin.PM",
      "q-fin.TR",
      "q-fin.RM"
    ],
    "short": "How assets are priced, capital is raised and risk is shared.",
    "why": "Machine learning, digital payments and climate risk are changing how markets work and how regulators keep the system stable.",
    "levels": [
      {
        "c": [
          "Time value of money",
          "Bonds and stocks valuation",
          "Risk, return and diversification",
          "Financial statements",
          "CAPM basics"
        ],
        "s": "Excel, Python, pandas, Bloomberg Terminal",
        "r": [
          [
            "Investments",
            "Bodie, Kane & Marcus · 13th ed.",
            ""
          ],
          [
            "Corporate Finance",
            "Berk & DeMarzo · 5th ed.",
            ""
          ]
        ],
        "k": [
          [
            "MIT 15.401 Finance Theory I",
            ""
          ],
          [
            "Yale ECON 252 Financial Markets",
            ""
          ]
        ]
      },
      {
        "c": [
          "Options, futures and derivatives pricing",
          "Capital structure and payout policy",
          "Factor models",
          "Value at risk",
          "Banking and credit"
        ],
        "s": "Python, R, Excel VBA, QuantLib, WRDS",
        "r": [
          [
            "Options, Futures, and Other Derivatives",
            "Hull · 11th ed.",
            ""
          ],
          [
            "The Theory of Corporate Finance",
            "Tirole · 2006",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Stochastic discount factors",
          "Empirical asset pricing",
          "Market microstructure",
          "Corporate finance theory and contracts",
          "Financial econometrics"
        ],
        "s": "Python, R, Stata, MATLAB, WRDS, CRSP, TAQ",
        "r": [
          [
            "Asset Pricing",
            "Cochrane · rev. ed. 2005",
            ""
          ],
          [
            "Market Microstructure Theory",
            "O'Hara · 1995",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Machine learning in asset pricing",
          "Factor zoo and replication",
          "Fintech, stablecoins and payments",
          "Climate finance risk"
        ],
        "s": "Python, PyTorch, scikit-learn, R, WRDS",
        "r": [
          [
            "Empirical Asset Pricing via Machine Learning",
            "Gu, Kelly & Xiu · 2020",
            "doi:10.1093/rfs/hhaa009"
          ],
          [
            "Taming the Factor Zoo: A Test of New Factors",
            "Feng, Giglio & Xiu · 2020",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Which return predictors survive out of sample",
          "How stablecoins affect banks",
          "How to price climate risk in assets"
        ]
      }
    ]
  },
  {
    "id": "management",
    "code": "F53",
    "name": "Management",
    "area": "Social sciences",
    "src": [
      [
        "SSRN",
        "https://www.ssrn.com"
      ]
    ],
    "short": "How organisations set strategy, coordinate people and create value.",
    "why": "Generative AI, remote work and fast-changing markets are forcing firms to rethink jobs, teams and competitive advantage.",
    "levels": [
      {
        "c": [
          "Functions of management",
          "Organisational structure",
          "Motivation and teams",
          "Basic strategy frameworks",
          "Business ethics"
        ],
        "s": "Excel, PowerPoint, Miro",
        "r": [
          [
            "Organizational Behavior",
            "Robbins & Judge · 19th ed.",
            ""
          ],
          [
            "Competitive Strategy",
            "Porter · 1980",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Competitive advantage and industry analysis",
          "Operations and supply chains",
          "Entrepreneurship and business models",
          "Innovation management",
          "Leadership and decision making"
        ],
        "s": "Excel, Tableau, Python, Qualtrics",
        "r": [
          [
            "Matching Supply with Demand",
            "Cachon & Terwiesch · 4th ed.",
            ""
          ],
          [
            "The Innovator's Dilemma",
            "Christensen · 1997",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Resource-based view and dynamic capabilities",
          "Organisation theory",
          "Research design for field data",
          "Experiments in organisations",
          "Econometrics for management"
        ],
        "s": "Stata, R, Python, NVivo, Qualtrics",
        "r": [
          [
            "Firm Resources and Sustained Competitive Advantage",
            "Barney · 1991",
            "doi:10.1177/014920639101700108"
          ],
          [
            "Dynamic Capabilities and Strategic Management",
            "Teece, Pisano & Shuen · 1997",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Generative AI and knowledge work",
          "Remote and hybrid work",
          "Platform strategy and ecosystems",
          "Field experiments in firms"
        ],
        "s": "R, Stata, Python, Qualtrics, oTree",
        "r": [
          [
            "Experimental evidence on the productivity effects of generative artificial intelligence",
            "Noy & Zhang · 2023",
            "doi:10.1126/science.adh2586"
          ],
          [
            "Navigating the Jagged Technological Frontier",
            "Dell'Acqua et al. · 2023",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How AI changes team roles and skills",
          "Does hybrid work help or hurt innovation",
          "How platforms should share value with users"
        ]
      }
    ]
  },
  {
    "id": "marketing",
    "code": "F54",
    "name": "Marketing",
    "area": "Social sciences",
    "src": [
      [
        "SSRN",
        "https://www.ssrn.com"
      ]
    ],
    "short": "How people choose products, and how firms price, brand and advertise.",
    "why": "Digital platforms make nearly every ad and price testable, and generative AI is changing how firms reach and model consumers.",
    "levels": [
      {
        "c": [
          "Consumer decision process",
          "Segmentation, targeting and positioning",
          "The marketing mix",
          "Brand equity basics",
          "Survey design"
        ],
        "s": "Excel, Qualtrics, SPSS, Google Analytics",
        "r": [
          [
            "Marketing Management",
            "Kotler & Keller · 16th ed.",
            ""
          ],
          [
            "Consumer Behavior",
            "Solomon · 13th ed.",
            ""
          ]
        ],
        "k": [
          [
            "Wharton Introduction to Marketing (Coursera)",
            ""
          ]
        ]
      },
      {
        "c": [
          "Conjoint analysis",
          "Customer lifetime value",
          "A/B testing",
          "Pricing strategy and price discrimination",
          "Attribution modelling"
        ],
        "s": "R, Python, Sawtooth Software, Google Ads, Tableau",
        "r": [
          [
            "Marketing Engineering",
            "Lilien & Rangaswamy · 2nd ed.",
            ""
          ],
          [
            "Strategic Brand Management",
            "Keller · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Choice models: logit and BLP demand",
          "Behavioural decision theory",
          "Field experiments in marketing",
          "Advertising effects measurement",
          "Bayesian hierarchical models"
        ],
        "s": "R, Stata, Stan, Python, PyMC, Nielsen data",
        "r": [
          [
            "Discrete Choice Methods with Simulation",
            "Train · 2nd ed.",
            ""
          ],
          [
            "Bayesian Statistics and Marketing",
            "Rossi, Allenby & McCulloch · 2005",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "LLMs as simulated consumers",
          "Privacy-preserving ad measurement",
          "Algorithmic pricing",
          "Creator and influencer economics"
        ],
        "s": "Python, PyTorch, Hugging Face, R",
        "r": [
          [
            "Using LLMs for Market Research",
            "Brand, Israeli & Ngwe · 2023",
            ""
          ],
          [
            "Close Enough? A Large-Scale Exploration of Non-Experimental Approaches to Advertising Measurement",
            "Gordon, Moakler & Zettelmeyer · 2023",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Can AI-simulated shoppers replace surveys",
          "Measuring ad impact without cookies",
          "When does algorithmic pricing hurt consumers"
        ]
      }
    ]
  },
  {
    "id": "cognitive-science",
    "code": "F55",
    "name": "Cognitive science",
    "area": "Social sciences",
    "arxiv": [
      "q-bio.NC",
      "cs.CL",
      "cs.AI"
    ],
    "short": "How minds perceive, remember, reason and use language.",
    "why": "Large language models give cognitive science new tools and new rivals, forcing sharper theories of what thinking requires.",
    "levels": [
      {
        "c": [
          "Perception and attention",
          "Memory systems",
          "Concepts and categories",
          "Language basics",
          "Experimental methods"
        ],
        "s": "PsychoPy, jsPsych, R, Excel",
        "r": [
          [
            "Cognitive Psychology",
            "Goldstein · 5th ed.",
            ""
          ],
          [
            "How the Mind Works",
            "Pinker · 1997",
            ""
          ]
        ],
        "k": [
          [
            "MIT 9.00SC Introduction to Psychology",
            ""
          ]
        ]
      },
      {
        "c": [
          "Working memory models",
          "Psycholinguistics",
          "Embodied and situated cognition",
          "Reinforcement learning in the brain",
          "Signal detection theory"
        ],
        "s": "R, Python, PsychoPy, lme4, EEGLAB",
        "r": [
          [
            "Cognitive Science: An Introduction to the Science of the Mind",
            "Bermúdez · 3rd ed.",
            ""
          ],
          [
            "The Embodied Mind",
            "Varela, Thompson & Rosch · 1991",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Bayesian models of cognition",
          "Connectionist and neural network models",
          "Computational-level analysis",
          "Model comparison and fitting",
          "Neuroimaging of cognition"
        ],
        "s": "Python, PyTorch, Stan, MNE-Python, fMRIPrep",
        "r": [
          [
            "Bayesian Models of Cognition",
            "Griffiths, Chater & Tenenbaum · 2024",
            ""
          ],
          [
            "Vision",
            "Marr · 1982",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "LLMs as models of human cognition",
          "Resource-rational analysis",
          "Language versus thought",
          "Developmental learning efficiency"
        ],
        "s": "Python, PyTorch, Hugging Face, TransformerLens",
        "r": [
          [
            "Dissociating language and thought in large language models",
            "Mahowald et al. · 2024",
            "arxiv:2301.06627"
          ],
          [
            "Using cognitive psychology to understand GPT-3",
            "Binz & Schulz · 2023",
            "arxiv:2206.14576"
          ]
        ],
        "k": [],
        "o": [
          "Do language models think like people",
          "Why children learn from so little data",
          "What role does the body play in thought"
        ]
      }
    ]
  },
  {
    "id": "education",
    "code": "F56",
    "name": "Education",
    "area": "Social sciences",
    "src": [
      [
        "EdArXiv",
        "https://edarxiv.org"
      ],
      [
        "SSRN",
        "https://www.ssrn.com"
      ]
    ],
    "short": "How people learn, and how schools and policy can help them.",
    "why": "AI tutors, learning loss after the pandemic and rising college costs make evidence on what works in education urgent.",
    "levels": [
      {
        "c": [
          "Theories of learning",
          "Curriculum design",
          "Classroom assessment",
          "Equity in education",
          "History of schooling"
        ],
        "s": "Excel, Google Forms, Zotero, SPSS",
        "r": [
          [
            "How People Learn",
            "National Research Council · 2000",
            ""
          ],
          [
            "Democracy and Education",
            "Dewey · 1916",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Learning sciences",
          "Formative assessment",
          "Educational technology design",
          "Higher education systems",
          "Mixed methods research"
        ],
        "s": "R, NVivo, Qualtrics, Moodle, Canvas",
        "r": [
          [
            "The Cambridge Handbook of the Learning Sciences",
            "Sawyer (ed.) · 3rd ed.",
            ""
          ],
          [
            "Visible Learning",
            "Hattie · 2009",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Psychometrics and item response theory",
          "Causal inference in education",
          "Multilevel models",
          "Education policy analysis",
          "Learning analytics"
        ],
        "s": "R, lavaan, mirt, Stata, HLM, Python",
        "r": [
          [
            "Methods Matter",
            "Murnane & Willett · 2011",
            ""
          ],
          [
            "Educational Measurement",
            "Brennan (ed.) · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Generative AI tutors",
          "Pandemic learning recovery",
          "Knowledge tracing",
          "Assessment in the age of AI"
        ],
        "s": "Python, R, PyTorch, OpenAI API",
        "r": [
          [
            "Generative AI Can Harm Learning",
            "Bastani et al. · 2024",
            ""
          ],
          [
            "AI tutoring outperforms in-class active learning",
            "Kestin et al. · 2025",
            ""
          ]
        ],
        "k": [],
        "o": [
          "When does AI help or hurt learning",
          "How to grade work when AI can write it",
          "What closes achievement gaps at scale"
        ]
      }
    ]
  },
  {
    "id": "anthropology",
    "code": "F57",
    "name": "Anthropology",
    "area": "Social sciences",
    "src": [
      [
        "SocArXiv",
        "https://osf.io/preprints/socarxiv"
      ],
      [
        "JSTOR",
        "https://www.jstor.org"
      ]
    ],
    "short": "Human cultures, bodies and languages studied across time and place.",
    "why": "Ethnography explains how people actually live with climate change, health crises and digital platforms, beyond what surveys show.",
    "levels": [
      {
        "c": [
          "Culture and cultural relativism",
          "Kinship and social organisation",
          "Human evolution",
          "Language and society",
          "Fieldwork basics"
        ],
        "s": "Zotero, field notebooks, Otter.ai, Excel",
        "r": [
          [
            "Cultural Anthropology",
            "Kottak · 18th ed.",
            ""
          ],
          [
            "Small Places, Large Issues",
            "Eriksen · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Participant observation",
          "Medical anthropology",
          "Linguistic anthropology",
          "Biological anthropology and human variation",
          "Ethics of fieldwork"
        ],
        "s": "NVivo, ATLAS.ti, ELAN, Praat, QGIS",
        "r": [
          [
            "Writing Ethnographic Fieldnotes",
            "Emerson, Fretz & Shaw · 2nd ed.",
            ""
          ],
          [
            "The Interpretation of Cultures",
            "Geertz · 1973",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Anthropological theory",
          "Political economy and anthropology",
          "Multispecies ethnography",
          "Research design and grant writing",
          "Digital and online ethnography"
        ],
        "s": "ATLAS.ti, MAXQDA, R, QGIS, Zotero",
        "r": [
          [
            "Writing Culture",
            "Clifford & Marcus (eds.) · 1986",
            ""
          ],
          [
            "The Mushroom at the End of the World",
            "Tsing · 2015",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Ethnography of algorithms and AI",
          "Anthropology of the Anthropocene",
          "Global health and pandemics",
          "Decolonising the discipline"
        ],
        "s": "MAXQDA, Python, social media APIs, QGIS",
        "r": [
          [
            "Computing Taste",
            "Seaver · 2022",
            ""
          ],
          [
            "Field Guide to the Patchy Anthropocene",
            "Tsing et al. · 2024",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How to do fieldwork inside platforms",
          "How communities adapt to climate loss",
          "Who owns ethnographic knowledge"
        ]
      }
    ]
  },
  {
    "id": "law",
    "code": "F58",
    "name": "Law",
    "area": "Social sciences",
    "src": [
      [
        "SSRN",
        "https://www.ssrn.com"
      ],
      [
        "Legal Information Institute",
        "https://www.law.cornell.edu"
      ]
    ],
    "short": "The rules societies make, and how courts and institutions apply them.",
    "why": "Courts and legislatures are now deciding how AI, data and platforms are regulated, with global effects.",
    "levels": [
      {
        "c": [
          "Sources of law and legal reasoning",
          "Contracts",
          "Torts",
          "Constitutional structure",
          "Reading cases"
        ],
        "s": "Westlaw, LexisNexis, Legal Information Institute, Zotero",
        "r": [
          [
            "Learning Legal Rules",
            "Holland & Webb · 11th ed.",
            ""
          ],
          [
            "The Concept of Law",
            "Hart · 3rd ed.",
            ""
          ]
        ],
        "k": [
          [
            "Yale Open: Moot Court",
            ""
          ]
        ]
      },
      {
        "c": [
          "Constitutional rights and judicial review",
          "Criminal law and procedure",
          "International law basics",
          "Intellectual property",
          "Legal writing"
        ],
        "s": "Westlaw, Lexis+, HeinOnline, Bluebook",
        "r": [
          [
            "Economic Analysis of Law",
            "Posner · 9th ed.",
            ""
          ],
          [
            "Intellectual Property in the New Technological Age",
            "Menell, Lemley & Merges · current ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Law and economics",
          "Empirical legal studies",
          "Comparative law",
          "Jurisprudence",
          "Regulatory design"
        ],
        "s": "R, Stata, CourtListener, HeinOnline, Python",
        "r": [
          [
            "Foundations of Economic Analysis of Law",
            "Shavell · 2004",
            ""
          ],
          [
            "Law's Empire",
            "Dworkin · 1986",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Copyright and generative AI",
          "AI regulation (EU AI Act)",
          "Platform and data governance",
          "Computational legal analysis"
        ],
        "s": "Python, Hugging Face, CourtListener, EUR-Lex",
        "r": [
          [
            "Talkin' 'Bout AI Generation: Copyright and the Generative-AI Supply Chain",
            "Lee, Cooper & Grimmelmann · 2024",
            "arxiv:2309.08133"
          ],
          [
            "Fair Learning",
            "Lemley & Casey · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Is training AI on books fair use",
          "Who is liable when AI causes harm",
          "Can courts use AI fairly"
        ]
      }
    ]
  },
  {
    "id": "public-policy",
    "code": "F59",
    "name": "Public policy",
    "area": "Social sciences",
    "src": [
      [
        "SSRN",
        "https://www.ssrn.com"
      ],
      [
        "NBER",
        "https://www.nber.org"
      ]
    ],
    "short": "Designing and testing what governments do, and what it costs.",
    "why": "Governments face climate, health, technology and budget pressures at once, and need credible evidence on what works.",
    "levels": [
      {
        "c": [
          "The policy process",
          "Market failure and public goods",
          "Cost-benefit basics",
          "Public budgets",
          "Policy memo writing"
        ],
        "s": "Excel, Stata, R, data.gov",
        "r": [
          [
            "Public Finance and Public Policy",
            "Gruber · 7th ed.",
            ""
          ],
          [
            "A Practical Guide for Policy Analysis",
            "Bardach & Patashnik · 6th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Programme evaluation",
          "Randomised controlled trials",
          "Health policy and insurance",
          "Environmental regulation",
          "Social safety nets"
        ],
        "s": "Stata, R, fixest, ArcGIS, Census data",
        "r": [
          [
            "Mastering 'Metrics",
            "Angrist & Pischke · 2014",
            ""
          ],
          [
            "Running Randomized Evaluations",
            "Glennerster & Takavarasha · 2013",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Causal inference for policy",
          "Tax incidence and optimal taxation",
          "Political economy of policy",
          "Regulatory impact analysis",
          "Administrative data"
        ],
        "s": "Stata, R, Python, IPUMS, synthdid",
        "r": [
          [
            "Causal Inference: What If",
            "Hernán & Robins · 2020",
            ""
          ],
          [
            "Public Economics",
            "Atkinson & Stiglitz · 2015 ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Staggered and synthetic designs",
          "Tech and AI policy",
          "Climate policy evaluation",
          "Algorithms in public services"
        ],
        "s": "R, did, synthdid, Python, DoubleML",
        "r": [
          [
            "Difference-in-differences with multiple time periods",
            "Callaway & Sant'Anna · 2021",
            "doi:10.1016/j.jeconom.2020.12.001"
          ],
          [
            "Synthetic Difference-in-Differences",
            "Arkhangelsky et al. · 2021",
            "doi:10.1257/aer.20190159"
          ]
        ],
        "k": [],
        "o": [
          "How to regulate AI without stopping progress",
          "Which climate policies cut emissions most cheaply",
          "Do algorithms make welfare decisions fairer"
        ]
      }
    ]
  },
  {
    "id": "urban-studies",
    "code": "F60",
    "name": "Urban studies",
    "area": "Social sciences",
    "src": [
      [
        "SSRN",
        "https://www.ssrn.com"
      ],
      [
        "SocArXiv",
        "https://osf.io/preprints/socarxiv"
      ]
    ],
    "short": "How cities grow, house people, move them and divide them.",
    "why": "Most people now live in cities, where housing costs, remote work and climate risk are reshaping daily life.",
    "levels": [
      {
        "c": [
          "Urbanisation history",
          "Land use and zoning",
          "Housing markets",
          "Transport basics",
          "Urban inequality"
        ],
        "s": "Excel, QGIS, Google Earth, Census data",
        "r": [
          [
            "The Death and Life of Great American Cities",
            "Jacobs · 1961",
            ""
          ],
          [
            "Triumph of the City",
            "Glaeser · 2011",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Urban planning methods",
          "Housing policy and affordability",
          "Mobility and transit planning",
          "Urban economics: agglomeration",
          "Urban geography and segregation"
        ],
        "s": "QGIS, ArcGIS, R, sf, OpenStreetMap",
        "r": [
          [
            "Urban Economics",
            "O'Sullivan · 9th ed.",
            ""
          ],
          [
            "The City Reader",
            "LeGates & Stout (eds.) · 7th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Spatial econometrics",
          "Transport and land-use models",
          "Gentrification and displacement",
          "Urban political economy",
          "Spatial data science"
        ],
        "s": "R, PySAL, GeoPandas, MATSim, PostGIS",
        "r": [
          [
            "The Economics of Urban Agglomeration and Spatial Economy",
            "Fujita & Thisse · 2nd ed.",
            ""
          ],
          [
            "Evicted",
            "Desmond · 2016",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Remote work and city centres",
          "Smart city data and surveillance",
          "Climate adaptation in cities",
          "The 15-minute city"
        ],
        "s": "Python, OSMnx, GeoPandas, mobility data, Kepler.gl",
        "r": [
          [
            "Introducing the '15-Minute City'",
            "Moreno et al. · 2021",
            "doi:10.3390/smartcities4010006"
          ],
          [
            "Why Working from Home Will Stick",
            "Barrero, Bloom & Davis · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Will downtowns recover from remote work",
          "How to build housing fast and fairly",
          "Who benefits from smart-city data"
        ]
      }
    ]
  },
  {
    "id": "intl-relations",
    "code": "F61",
    "name": "International relations",
    "area": "Social sciences",
    "src": [
      [
        "SSRN",
        "https://www.ssrn.com"
      ],
      [
        "JSTOR",
        "https://www.jstor.org"
      ]
    ],
    "short": "War, trade, diplomacy and cooperation between states and beyond.",
    "why": "Great-power rivalry, sanctions and wars in Europe and the Middle East have made the field newly central.",
    "levels": [
      {
        "c": [
          "Realism, liberalism and constructivism",
          "The state system",
          "Causes of war",
          "International organisations",
          "Foreign policy decision-making"
        ],
        "s": "Zotero, Excel, UN data portals, World Bank data",
        "r": [
          [
            "Theory of International Politics",
            "Waltz · 1979",
            ""
          ],
          [
            "World Politics: Interests, Interactions, Institutions",
            "Frieden, Lake & Schultz · 5th ed.",
            ""
          ]
        ],
        "k": [
          [
            "Yale Open: Introduction to International Relations",
            ""
          ]
        ]
      },
      {
        "c": [
          "Security studies and deterrence",
          "International political economy",
          "Conflict and peacebuilding",
          "Diplomacy and negotiation",
          "Global governance"
        ],
        "s": "R, Stata, COW data, UCDP data, ACLED",
        "r": [
          [
            "Arms and Influence",
            "Schelling · 1966",
            ""
          ],
          [
            "After Hegemony",
            "Keohane · 1984",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Bargaining models of war",
          "Quantitative conflict research",
          "Sanctions and economic statecraft",
          "Institutions and compliance",
          "Text analysis of diplomacy"
        ],
        "s": "R, Stata, Python, quanteda, GDELT",
        "r": [
          [
            "Rationalist Explanations for War",
            "Fearon · 1995",
            "doi:10.1017/S0020818300033324"
          ],
          [
            "Social Theory of International Politics",
            "Wendt · 1999",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Weaponised interdependence",
          "US-China rivalry",
          "AI and military power",
          "Crisis of the liberal order"
        ],
        "s": "Python, R, ACLED, GDELT, LLM text tools",
        "r": [
          [
            "Underground Empire",
            "Farrell & Newman · 2023",
            ""
          ],
          [
            "Challenges to the Liberal Order",
            "Lake, Martin & Risse · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Can sanctions still change state behaviour",
          "How AI changes deterrence",
          "What replaces the liberal order"
        ]
      }
    ]
  },
  {
    "id": "archaeology",
    "code": "F62",
    "name": "Archaeology",
    "area": "Humanities",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ]
    ],
    "short": "The human past reconstructed from material remains.",
    "why": "Ancient DNA, lidar and machine learning are rewriting what we know about migration, cities and early societies.",
    "levels": [
      {
        "c": [
          "Stratigraphy and dating",
          "Prehistory overview",
          "Excavation methods",
          "Artefact analysis",
          "Cultural heritage"
        ],
        "s": "Excel, total station, Harris matrix, Zotero",
        "r": [
          [
            "Archaeology: Theories, Methods and Practice",
            "Renfrew & Bahn · 8th ed.",
            ""
          ],
          [
            "Archaeological Theory: An Introduction",
            "Johnson · 3rd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Classical archaeology",
          "Bioarchaeology and human remains",
          "Landscape archaeology",
          "Radiocarbon and Bayesian chronology",
          "Heritage management"
        ],
        "s": "QGIS, ArcGIS, OxCal, Agisoft Metashape, R",
        "r": [
          [
            "Classical Archaeology",
            "Alcock & Osborne (eds.) · 2nd ed.",
            ""
          ],
          [
            "Bioarchaeology: Interpreting Behavior from the Human Skeleton",
            "Larsen · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Archaeological theory",
          "Spatial and quantitative analysis",
          "Ancient DNA and isotopes",
          "Remote sensing and lidar",
          "Digital recording and 3D models"
        ],
        "s": "R, QGIS, GRASS GIS, CloudCompare, Blender",
        "r": [
          [
            "Quantifying Archaeology",
            "Shennan · 2nd ed.",
            ""
          ],
          [
            "Who We Are and How We Got Here",
            "Reich · 2018",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Machine learning on lidar and satellite images",
          "Ancient DNA and population history",
          "Origins of inequality",
          "Ethics of heritage and repatriation"
        ],
        "s": "Python, PyTorch, Google Earth Engine, QGIS",
        "r": [
          [
            "The Dawn of Everything",
            "Graeber & Wengrow · 2021",
            ""
          ],
          [
            "The genetic history of the Southern Arc",
            "Lazaridis et al. · 2022",
            ""
          ]
        ],
        "k": [],
        "o": [
          "Can AI find sites faster than surveyors",
          "How ancient DNA should be used ethically",
          "Why early cities took different forms"
        ]
      }
    ]
  },
  {
    "id": "classics",
    "code": "F63",
    "name": "Classics",
    "area": "Humanities",
    "src": [
      [
        "Perseus Digital Library",
        "https://www.perseus.tufts.edu"
      ],
      [
        "JSTOR",
        "https://www.jstor.org"
      ]
    ],
    "short": "Greek and Roman languages, texts, history and thought.",
    "why": "Digital tools, from AI that restores inscriptions to scans of burnt papyri, are opening texts unread for two thousand years.",
    "levels": [
      {
        "c": [
          "Greek grammar",
          "Latin grammar",
          "Greek and Roman history survey",
          "Myth and epic",
          "Reading in translation"
        ],
        "s": "Perseus, Logeion, Zotero, Latin and Greek keyboards",
        "r": [
          [
            "Wheelock's Latin",
            "Wheelock & LaFleur · 7th ed.",
            ""
          ],
          [
            "Athenaze",
            "Balme & Lawall · 3rd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Reading Greek and Latin authors",
          "Ancient philosophy: Plato and Aristotle",
          "Roman history and institutions",
          "Epigraphy basics",
          "Reception of antiquity"
        ],
        "s": "Perseus, TLG, PHI Latin Texts, L'Année philologique",
        "r": [
          [
            "SPQR",
            "Beard · 2015",
            ""
          ],
          [
            "The Greeks and the Irrational",
            "Dodds · 1951",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Textual criticism",
          "Papyrology",
          "Ancient economic and social history",
          "Prose composition",
          "Reception studies theory"
        ],
        "s": "TLG, Papyri.info, Trismegistos, EpiDoc, Leiden+",
        "r": [
          [
            "Textual Criticism and Editorial Technique",
            "West · 1973",
            ""
          ],
          [
            "The Ancient Economy",
            "Finley · 1973",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "AI restoration of inscriptions",
          "Reading carbonised papyri",
          "Race and identity in antiquity",
          "Computational stylometry"
        ],
        "s": "Python, PyTorch, CLTK, Stylo (R)",
        "r": [
          [
            "Restoring and attributing ancient texts using deep neural networks",
            "Assael et al. · 2022",
            "doi:10.1038/s41586-022-04448-z"
          ],
          [
            "Contextualizing ancient texts with generative neural networks",
            "Assael et al. · 2025",
            ""
          ]
        ],
        "k": [],
        "o": [
          "What can AI reliably restore in damaged texts",
          "What the Herculaneum scrolls contain",
          "Why classics still matters outside the West"
        ]
      }
    ]
  },
  {
    "id": "religious-studies",
    "code": "F64",
    "name": "Religious studies",
    "area": "Humanities",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ],
      [
        "PhilPapers",
        "https://philpapers.org"
      ]
    ],
    "short": "Religious traditions, texts and practices studied comparatively and historically.",
    "why": "Religion shapes politics, migration and conflict worldwide, and new questions arise as faith communities meet digital media and AI.",
    "levels": [
      {
        "c": [
          "World religions survey",
          "Sacred texts and scripture",
          "Ritual and practice",
          "Religion and society",
          "Theories of religion"
        ],
        "s": "Zotero, Bible and Qur'an concordances, JSTOR",
        "r": [
          [
            "The World's Religions",
            "Smith · 1991",
            ""
          ],
          [
            "Eight Theories of Religion",
            "Pals · 3rd ed.",
            ""
          ]
        ],
        "k": [
          [
            "Yale Open: Introduction to the New Testament",
            ""
          ]
        ]
      },
      {
        "c": [
          "Buddhism: texts and history",
          "Early Christianity",
          "Islam: Qur'an and tradition",
          "Sociology of religion",
          "Method in comparative religion"
        ],
        "s": "SuttaCentral, Accordance, Quran.com, NVivo",
        "r": [
          [
            "The Sacred Canopy",
            "Berger · 1967",
            ""
          ],
          [
            "An Introduction to Buddhism",
            "Harvey · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Scriptural languages and philology",
          "Religion and secularism",
          "Ethnography of religion",
          "Cognitive science of religion",
          "History of religions theory"
        ],
        "s": "Logos, CBETA, Zotero, MAXQDA, R",
        "r": [
          [
            "A Secular Age",
            "Taylor · 2007",
            ""
          ],
          [
            "Formations of the Secular",
            "Asad · 2003",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Religion online and in AI",
          "Religion and nationalism",
          "Cultural evolution of religion",
          "Digital editions of sacred texts"
        ],
        "s": "Python, Voyant Tools, Transkribus, R",
        "r": [
          [
            "The WEIRDest People in the World",
            "Henrich · 2020",
            ""
          ],
          [
            "Religion and Artificial Intelligence: An Introduction",
            "Singler · 2024",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How AI changes religious authority",
          "Why religion and nationalism are merging again",
          "Did big gods help societies grow"
        ]
      }
    ]
  },
  {
    "id": "comparative-lit",
    "code": "F65",
    "name": "Comparative literature",
    "area": "Humanities",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ],
      [
        "Humanities Commons",
        "https://hcommons.org"
      ]
    ],
    "short": "Reading literature across languages, cultures and forms.",
    "why": "Literature now circulates globally through translation and digital platforms, so understanding how texts travel and change matters more than ever.",
    "levels": [
      {
        "c": [
          "Close reading",
          "Literary genres and periods",
          "Introduction to world literature",
          "Basic narrative terms",
          "Reading in translation"
        ],
        "s": "Zotero, Google Books, Project Gutenberg",
        "r": [
          [
            "Literary Theory: A Very Short Introduction",
            "Culler · 2nd ed.",
            ""
          ],
          [
            "What Is World Literature?",
            "Damrosch · 2003",
            ""
          ]
        ],
        "k": [
          [
            "Yale ENGL 300 Introduction to Theory of Literature",
            "https://oyc.yale.edu/english/engl-300"
          ]
        ]
      },
      {
        "c": [
          "Narratology: focalisation, time, voice",
          "Postcolonial theory",
          "Translation and untranslatability",
          "Genre and form across traditions",
          "Comparative method"
        ],
        "s": "Zotero, Voyant Tools, MLA International Bibliography",
        "r": [
          [
            "Narrative Discourse: An Essay in Method",
            "Genette · 1980",
            ""
          ],
          [
            "Orientalism",
            "Said · 1978",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "World-systems approaches to literature",
          "Hybridity and diaspora",
          "Theories of translation and world literature",
          "Archive and reception studies",
          "Digital and distant reading"
        ],
        "s": "Voyant Tools, Python, NLTK, Gephi, Zotero",
        "r": [
          [
            "The Location of Culture",
            "Bhabha · 1994",
            ""
          ],
          [
            "Against World Literature",
            "Apter · 2013",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Computational literary studies",
          "Planetary and ecological literature",
          "Global literary markets and prizes",
          "Race and quantitative reading"
        ],
        "s": "Python, spaCy, R, Voyant Tools, HathiTrust Research Center",
        "r": [
          [
            "Redlining Culture: A Data History of Racial Inequality and Postwar Fiction",
            "So · 2020",
            ""
          ],
          [
            "The Values in Numbers: Reading Japanese Literature in a Global Information Age",
            "Long · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "What counts as world literature today",
          "Can computers read across languages fairly",
          "How platforms reshape literary canons"
        ]
      }
    ]
  },
  {
    "id": "translation-studies",
    "code": "F66",
    "name": "Translation studies",
    "area": "Humanities",
    "arxiv": [
      "cs.CL"
    ],
    "short": "How meaning moves between languages, by people and machines.",
    "why": "Machine translation and large language models now handle huge volumes of text, raising new questions about quality, labour and cultural fidelity.",
    "levels": [
      {
        "c": [
          "Equivalence and meaning",
          "Source and target texts",
          "Translation strategies",
          "Bilingual dictionaries and corpora",
          "History of translation"
        ],
        "s": "SDL Trados, memoQ, Linguee, Zotero",
        "r": [
          [
            "Introducing Translation Studies",
            "Munday · 5th ed.",
            ""
          ],
          [
            "In Other Words: A Coursebook on Translation",
            "Baker · 3rd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Literary translation",
          "Localisation and software strings",
          "Consecutive and simultaneous interpreting",
          "Translation memory and terminology",
          "Post-editing machine translation"
        ],
        "s": "SDL Trados Studio, memoQ, Phrase, DeepL, Sketch Engine",
        "r": [
          [
            "The Translator's Invisibility",
            "Venuti · 1995",
            ""
          ],
          [
            "Introducing Interpreting Studies",
            "Pöchhacker · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Descriptive translation studies",
          "Corpus-based translation research",
          "Neural machine translation",
          "Quality evaluation metrics",
          "Translation sociology and history"
        ],
        "s": "Python, Hugging Face Transformers, SacreBLEU, AntConc, Sketch Engine",
        "r": [
          [
            "Descriptive Translation Studies and Beyond",
            "Toury · 1995",
            ""
          ],
          [
            "Attention Is All You Need",
            "Vaswani et al. · 2017",
            "arxiv:1706.03762"
          ]
        ],
        "k": []
      },
      {
        "c": [
          "LLM-based translation",
          "Low-resource languages",
          "Automatic quality estimation",
          "Human–AI translation workflows"
        ],
        "s": "Python, Hugging Face, COMET, NLLB, memoQ",
        "r": [
          [
            "No Language Left Behind: Scaling Human-Centered Machine Translation",
            "NLLB Team · 2022",
            "arxiv:2207.04672"
          ],
          [
            "Large Language Models Are State-of-the-Art Evaluators of Translation Quality",
            "Kocmi & Federmann · 2023",
            "arxiv:2302.14520"
          ]
        ],
        "k": [],
        "o": [
          "What stays human in translation",
          "How to serve low-resource languages",
          "How to judge literary MT quality"
        ]
      }
    ]
  },
  {
    "id": "east-asian-studies",
    "code": "F67",
    "name": "East Asian studies",
    "area": "Humanities",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ],
      [
        "Association for Asian Studies",
        "https://www.asianstudies.org"
      ]
    ],
    "short": "History, languages and cultures of China, Japan, Korea and Southeast Asia.",
    "why": "East Asia is central to the world economy, geopolitics and culture, and its histories shape current debates on nationalism and memory.",
    "levels": [
      {
        "c": [
          "Modern Chinese history",
          "Modern Japanese history",
          "Korean history and division",
          "Language foundations",
          "Religion and philosophy in East Asia"
        ],
        "s": "Zotero, Pleco, Anki",
        "r": [
          [
            "The Search for Modern China",
            "Spence · 3rd ed.",
            ""
          ],
          [
            "A Modern History of Japan",
            "Gordon · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Empire and colonialism in Asia",
          "Revolution and the Cold War",
          "Southeast Asian states and societies",
          "Literary and visual cultures",
          "Reading primary sources"
        ],
        "s": "Zotero, CNKI, CiNii, Pleco",
        "r": [
          [
            "Korea's Place in the Sun",
            "Cumings · 2005",
            ""
          ],
          [
            "Rescuing History from the Nation",
            "Duara · 1995",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Historiography of East Asia",
          "Comparative economic history",
          "Classical languages and paleography",
          "Area studies debates",
          "Digital archives and mapping"
        ],
        "s": "Zotero, QGIS, MARKUS, China Biographical Database",
        "r": [
          [
            "The Great Divergence",
            "Pomeranz · 2000",
            ""
          ],
          [
            "Imagined Communities",
            "Anderson · 1983",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "War memory and reconciliation",
          "China's global role",
          "Digital humanities for Asian sources",
          "Transnational popular culture"
        ],
        "s": "Python, QGIS, MARKUS, Voyant Tools",
        "r": [
          [
            "China's Good War",
            "Mitter · 2020",
            ""
          ],
          [
            "Empire and Righteous Nation",
            "Westad · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How war memory shapes regional politics",
          "How to read sources across scripts at scale",
          "What Korean and Japanese pop culture says about soft power"
        ]
      }
    ]
  },
  {
    "id": "studio-art",
    "code": "F68",
    "name": "Studio art",
    "area": "Arts & design",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ],
      [
        "Europeana",
        "https://www.europeana.eu"
      ]
    ],
    "short": "Making art by hand and with media, from drawing to installation.",
    "why": "Artists are rethinking materials, sustainability and AI image tools, making studio practice a site of both craft and critical inquiry.",
    "levels": [
      {
        "c": [
          "Observational drawing",
          "Colour theory",
          "Composition and design",
          "Basic painting techniques",
          "Visual literacy"
        ],
        "s": "Graphite, charcoal, acrylics, Procreate, Adobe Photoshop",
        "r": [
          [
            "Drawing on the Right Side of the Brain",
            "Edwards · 4th ed.",
            ""
          ],
          [
            "Ways of Seeing",
            "Berger · 1972",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Oil painting and mixed media",
          "Sculpture: modelling, casting, fabrication",
          "Printmaking: relief, intaglio, screenprint",
          "Installation and site",
          "Critique and portfolio"
        ],
        "s": "Oil paints, clay, plaster, etching press, Adobe Illustrator, Blender",
        "r": [
          [
            "Interaction of Color",
            "Albers · 1963",
            ""
          ],
          [
            "Installation Art: A Critical History",
            "Bishop · 2005",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Developing a sustained body of work",
          "Contemporary art theory",
          "Social practice and participation",
          "New media and interactive art",
          "Exhibition making"
        ],
        "s": "TouchDesigner, Arduino, Processing, Blender, Adobe Premiere Pro",
        "r": [
          [
            "Artificial Hells: Participatory Art and the Politics of Spectatorship",
            "Bishop · 2012",
            ""
          ],
          [
            "The Originality of the Avant-Garde and Other Modernist Myths",
            "Krauss · 1985",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "AI and generative imagery",
          "Sustainable materials and ecology",
          "Art and labour economics",
          "Hybrid physical–digital work"
        ],
        "s": "Stable Diffusion, ComfyUI, TouchDesigner, Unreal Engine, Blender",
        "r": [
          [
            "AI Art: Machine Visions and Warped Dreams",
            "Zylinska · 2020",
            ""
          ],
          [
            "Art in the After-Culture",
            "Davis · 2022",
            ""
          ]
        ],
        "k": [],
        "o": [
          "What authorship means with AI tools",
          "How to make art with less waste",
          "How artists can earn a stable living"
        ]
      }
    ]
  },
  {
    "id": "photography",
    "code": "F69",
    "name": "Photography",
    "area": "Arts & design",
    "arxiv": [
      "cs.CV",
      "eess.IV"
    ],
    "short": "Making and understanding images with cameras, film and computation.",
    "why": "Phones and AI now shape most images we see, so questions of truth, craft and authorship in photography are newly urgent.",
    "levels": [
      {
        "c": [
          "Exposure: aperture, shutter, ISO",
          "Composition and light",
          "Digital workflow",
          "Black-and-white darkroom basics",
          "Looking at photographs"
        ],
        "s": "Adobe Lightroom, Adobe Photoshop, DSLR or mirrorless camera",
        "r": [
          [
            "The Photographer's Eye",
            "Szarkowski · 1966",
            ""
          ],
          [
            "On Photography",
            "Sontag · 1977",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Documentary and photojournalism",
          "Studio lighting",
          "Fine-art series and sequencing",
          "Colour management and printing",
          "History of photography"
        ],
        "s": "Adobe Lightroom, Capture One, Photoshop, InDesign",
        "r": [
          [
            "Camera Lucida",
            "Barthes · 1980",
            ""
          ],
          [
            "The Negative",
            "Adams · 1981",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Photography theory and ethics",
          "Archives and visual history",
          "Photobook design",
          "Image processing pipelines",
          "Computational imaging"
        ],
        "s": "Photoshop, InDesign, Python, OpenCV, darktable",
        "r": [
          [
            "The Civil Contract of Photography",
            "Azoulay · 2008",
            ""
          ],
          [
            "Computer Vision: Algorithms and Applications",
            "Szeliski · 2nd ed.",
            "https://szeliski.org/Book/"
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Neural rendering and 3D capture",
          "Image provenance and authenticity",
          "Generative images and documentary truth",
          "Computational smartphone photography"
        ],
        "s": "Nerfstudio, COLMAP, Python, PyTorch, C2PA tools",
        "r": [
          [
            "NeRF: Representing Scenes as Neural Radiance Fields for View Synthesis",
            "Mildenhall et al. · 2020",
            "arxiv:2003.08934"
          ],
          [
            "3D Gaussian Splatting for Real-Time Radiance Field Rendering",
            "Kerbl et al. · 2023",
            "arxiv:2308.04079"
          ]
        ],
        "k": [],
        "o": [
          "Can we still trust news photos",
          "How to label AI-made images",
          "What a photograph is after neural rendering"
        ]
      }
    ]
  },
  {
    "id": "film-and-media",
    "code": "F70",
    "name": "Film & media",
    "area": "Arts & design",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ],
      [
        "Internet Archive",
        "https://archive.org"
      ]
    ],
    "short": "Studying and making films, television, animation and digital media.",
    "why": "Streaming, short video and AI tools are reshaping how stories are made, distributed and watched.",
    "levels": [
      {
        "c": [
          "Film form: mise-en-scène, editing, sound",
          "Film history overview",
          "Shot and scene analysis",
          "Basic camera and editing practice",
          "Genres and authorship"
        ],
        "s": "Adobe Premiere Pro, DaVinci Resolve, smartphone camera",
        "r": [
          [
            "Film Art: An Introduction",
            "Bordwell & Thompson · 12th ed.",
            ""
          ],
          [
            "What Is Cinema?",
            "Bazin · 1967",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Film theory: realism, psychoanalysis, feminism",
          "Documentary modes",
          "Television and seriality",
          "Animation principles",
          "Media industries"
        ],
        "s": "DaVinci Resolve, Avid Media Composer, After Effects, Toon Boom Harmony",
        "r": [
          [
            "Introduction to Documentary",
            "Nichols · 3rd ed.",
            ""
          ],
          [
            "Convergence Culture",
            "Jenkins · 2006",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "New media theory",
          "Spectatorship and affect",
          "Global and transnational cinema",
          "Archives and preservation",
          "Practice-based research"
        ],
        "s": "DaVinci Resolve, Blender, Unreal Engine, Python",
        "r": [
          [
            "The Language of New Media",
            "Manovich · 2001",
            ""
          ],
          [
            "Visual Pleasure and Narrative Cinema",
            "Mulvey · 1975",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Platforms and short-form video",
          "Streaming economics",
          "Virtual production",
          "Generative video and authorship"
        ],
        "s": "Unreal Engine, DaVinci Resolve, Runway, Python",
        "r": [
          [
            "TikTok: Creativity and Culture in Short Video",
            "Kaye, Zeng & Wikström · 2022",
            ""
          ],
          [
            "Media Disrupted: Surviving Pirates, Cannibals, and Streaming Wars",
            "Lotz · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How algorithms change storytelling",
          "What AI video means for film labour",
          "How to preserve born-digital media"
        ]
      }
    ]
  },
  {
    "id": "architecture",
    "code": "F71",
    "name": "Architecture",
    "area": "Arts & design",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ],
      [
        "Internet Archive",
        "https://archive.org"
      ]
    ],
    "short": "Designing buildings and places that are useful, beautiful and sustainable.",
    "why": "Buildings account for a large share of carbon emissions, so low-carbon design and computational tools are reshaping the profession.",
    "levels": [
      {
        "c": [
          "Form, space and order",
          "Architectural drawing and models",
          "Architectural history survey",
          "Site and context",
          "Materials basics"
        ],
        "s": "Rhino, AutoCAD, SketchUp, Adobe Illustrator",
        "r": [
          [
            "Architecture: Form, Space, and Order",
            "Ching · 4th ed.",
            ""
          ],
          [
            "Modern Architecture: A Critical History",
            "Frampton · 5th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Studio design projects",
          "Building technology and structures",
          "Environmental systems",
          "Urban design",
          "Landscape and public space"
        ],
        "s": "Rhino, Revit, Grasshopper, Enscape, Adobe InDesign",
        "r": [
          [
            "A Pattern Language",
            "Alexander et al. · 1977",
            ""
          ],
          [
            "Heating, Cooling, Lighting",
            "Lechner · 5th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Architectural theory",
          "Computational and parametric design",
          "Building performance simulation",
          "Urbanism and housing",
          "Design research methods"
        ],
        "s": "Grasshopper, Ladybug Tools, EnergyPlus, Revit, Python",
        "r": [
          [
            "Complexity and Contradiction in Architecture",
            "Venturi · 1966",
            ""
          ],
          [
            "The Second Digital Turn",
            "Carpo · 2017",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Embodied carbon and mass timber",
          "Reuse and circular construction",
          "AI in design and planning",
          "Climate adaptation"
        ],
        "s": "Grasshopper, One Click LCA, Ladybug Tools, Python, Revit",
        "r": [
          [
            "Modern Architecture and Climate: Design before Air Conditioning",
            "Barber · 2020",
            ""
          ],
          [
            "Beyond Digital: Design and Automation at the End of Modernity",
            "Carpo · 2023",
            ""
          ]
        ],
        "k": [],
        "o": [
          "How to build with near-zero carbon",
          "When to reuse rather than rebuild",
          "What AI changes in the design process"
        ]
      }
    ]
  },
  {
    "id": "graphic-design",
    "code": "F72",
    "name": "Graphic design",
    "area": "Arts & design",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ],
      [
        "Internet Archive",
        "https://archive.org"
      ]
    ],
    "short": "Communicating with type, image, layout, motion and data.",
    "why": "Design systems, motion and data graphics now shape how people read nearly everything on screens.",
    "levels": [
      {
        "c": [
          "Typography basics",
          "Grid and layout",
          "Colour and contrast",
          "Visual hierarchy",
          "History of graphic design"
        ],
        "s": "Adobe Illustrator, InDesign, Photoshop, Figma",
        "r": [
          [
            "Thinking with Type",
            "Lupton · 3rd ed.",
            ""
          ],
          [
            "Meggs' History of Graphic Design",
            "Meggs & Purvis · 6th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Branding and identity systems",
          "Editorial and book design",
          "Motion graphics",
          "Data visualisation basics",
          "Design for screens"
        ],
        "s": "Figma, Adobe InDesign, After Effects, Glyphs",
        "r": [
          [
            "Grid Systems in Graphic Design",
            "Müller-Brockmann · 1981",
            ""
          ],
          [
            "Designing Brand Identity",
            "Wheeler · 5th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Type design",
          "Design research and criticism",
          "Information design",
          "Interactive and generative design",
          "Accessibility standards"
        ],
        "s": "Glyphs, FontLab, D3.js, Processing, Figma",
        "r": [
          [
            "The Elements of Typographic Style",
            "Bringhurst · 4th ed.",
            ""
          ],
          [
            "The Visual Display of Quantitative Information",
            "Tufte · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Variable fonts and multilingual type",
          "Inclusive and accessible design",
          "Generative AI in design workflows",
          "Ethical data visualisation"
        ],
        "s": "Figma, Glyphs, Observable, D3.js, Adobe Firefly",
        "r": [
          [
            "Extra Bold: A Feminist, Inclusive, Anti-racist, Nonbinary Field Guide for Graphic Designers",
            "Lupton et al. · 2021",
            ""
          ],
          [
            "Data Feminism",
            "D'Ignazio & Klein · 2020",
            "https://data-feminism.mitpress.mit.edu"
          ]
        ],
        "k": [],
        "o": [
          "What designers do when AI makes layouts",
          "How to design for every script",
          "How to show data honestly"
        ]
      }
    ]
  },
  {
    "id": "game-design",
    "code": "F73",
    "name": "Game design",
    "area": "Arts & design",
    "arxiv": [
      "cs.AI",
      "cs.HC"
    ],
    "short": "Designing rules, worlds and stories that people play.",
    "why": "Games are a major cultural and economic medium, and AI is changing how game worlds and characters are built.",
    "levels": [
      {
        "c": [
          "Core mechanics and loops",
          "Player motivation",
          "Paper prototyping",
          "Playtesting",
          "Basic game programming"
        ],
        "s": "Unity, Godot, Twine, Figma",
        "r": [
          [
            "The Art of Game Design: A Book of Lenses",
            "Schell · 3rd ed.",
            ""
          ],
          [
            "A Theory of Fun for Game Design",
            "Koster · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Level design",
          "Narrative design and branching",
          "Systems and balance",
          "Game feel and UX",
          "Team production"
        ],
        "s": "Unity, Unreal Engine, Godot, Ink, Blender",
        "r": [
          [
            "Rules of Play",
            "Salen & Zimmerman · 2003",
            ""
          ],
          [
            "An Architectural Approach to Level Design",
            "Totten · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Game studies and ludology",
          "Serious and persuasive games",
          "Procedural content generation",
          "Game AI",
          "Player research methods"
        ],
        "s": "Unreal Engine, Unity ML-Agents, Python, Houdini",
        "r": [
          [
            "Half-Real: Video Games between Real Rules and Fictional Worlds",
            "Juul · 2005",
            ""
          ],
          [
            "Procedural Content Generation in Games",
            "Shaker, Togelius & Nelson · 2016",
            "https://www.pcgbook.com"
          ]
        ],
        "k": []
      },
      {
        "c": [
          "LLM-driven characters and dialogue",
          "Generative world models",
          "Games for health and learning",
          "Ethics of monetisation"
        ],
        "s": "Unity, Unreal Engine, Python, PyTorch, Inworld",
        "r": [
          [
            "Generative Agents: Interactive Simulacra of Human Behavior",
            "Park et al. · 2023",
            "arxiv:2304.03442"
          ],
          [
            "Genie: Generative Interactive Environments",
            "Bruce et al. · 2024",
            "arxiv:2402.15391"
          ]
        ],
        "k": [],
        "o": [
          "Can AI characters stay coherent and fun",
          "Will games be generated on the fly",
          "How to design fair monetisation"
        ]
      }
    ]
  },
  {
    "id": "music",
    "code": "F74",
    "name": "Music",
    "area": "Arts & design",
    "arxiv": [
      "cs.SD",
      "eess.AS"
    ],
    "short": "Making, studying and performing music across cultures and technologies.",
    "why": "Streaming, digital tools and AI generation are changing how music is composed, heard and valued.",
    "levels": [
      {
        "c": [
          "Notation and rudiments",
          "Diatonic harmony",
          "Ear training",
          "Music history survey",
          "Instrument or voice practice"
        ],
        "s": "MuseScore, Sibelius, GarageBand, Ableton Live",
        "r": [
          [
            "Tonal Harmony",
            "Kostka, Payne & Almén · 8th ed.",
            ""
          ],
          [
            "A History of Western Music",
            "Burkholder, Grout & Palisca · 10th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Counterpoint and chromatic harmony",
          "Musical form",
          "Composition techniques",
          "Ethnomusicology fieldwork",
          "Recording and production"
        ],
        "s": "Sibelius, Dorico, Ableton Live, Logic Pro, Pro Tools",
        "r": [
          [
            "Harmony and Voice Leading",
            "Aldwell, Schachter & Cadwallader · 5th ed.",
            ""
          ],
          [
            "Musicking: The Meanings of Performing and Listening",
            "Small · 1998",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Schenkerian and form analysis",
          "Historical musicology and sources",
          "Ethnomusicology theory",
          "Electronic and computer music",
          "Music information retrieval"
        ],
        "s": "Max/MSP, SuperCollider, Pure Data, Python, librosa",
        "r": [
          [
            "Elements of Sonata Theory",
            "Hepokoski & Darcy · 2006",
            ""
          ],
          [
            "Fundamentals of Music Processing",
            "Müller · 2nd ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Generative music models",
          "AI, copyright and royalties",
          "Decolonising music curricula",
          "Interactive and spatial audio"
        ],
        "s": "Python, PyTorch, Max/MSP, Ableton Live, Dolby Atmos Renderer",
        "r": [
          [
            "MusicLM: Generating Music From Text",
            "Agostinelli et al. · 2023",
            "arxiv:2301.11325"
          ],
          [
            "Simple and Controllable Music Generation",
            "Copet et al. · 2023",
            "arxiv:2306.05284"
          ]
        ],
        "k": [],
        "o": [
          "Who owns music made with AI",
          "How streaming pay can be fair",
          "How to teach music beyond the Western canon"
        ]
      }
    ]
  },
  {
    "id": "theatre-and-dance",
    "code": "F75",
    "name": "Theatre & dance",
    "area": "Arts & design",
    "src": [
      [
        "JSTOR",
        "https://www.jstor.org"
      ],
      [
        "Internet Archive",
        "https://archive.org"
      ]
    ],
    "short": "Making and studying live performance, from staging to choreography.",
    "why": "Live performance is adapting to digital stages, new audiences and debates about access and representation.",
    "levels": [
      {
        "c": [
          "Acting fundamentals",
          "Movement and body awareness",
          "Script analysis",
          "Theatre history survey",
          "Stagecraft basics"
        ],
        "s": "Final Draft, QLab, notebooks and rehearsal studio",
        "r": [
          [
            "The Empty Space",
            "Brook · 1968",
            ""
          ],
          [
            "History of the Theatre",
            "Brockett & Hildy · 10th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Directing and staging",
          "Choreographic composition",
          "Dramaturgy",
          "Lighting and sound design",
          "Devised theatre"
        ],
        "s": "QLab, ETC Eos, Vectorworks, Adobe Premiere Pro",
        "r": [
          [
            "A Director Prepares",
            "Bogart · 2001",
            ""
          ],
          [
            "Performance Studies: An Introduction",
            "Schechner · 4th ed.",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Performance theory",
          "Postdramatic theatre",
          "Dance studies and embodiment",
          "Archives and reconstruction",
          "Practice as research"
        ],
        "s": "QLab, Isadora, TouchDesigner, Vectorworks",
        "r": [
          [
            "Postdramatic Theatre",
            "Lehmann · 2006",
            ""
          ],
          [
            "Exhausting Dance: Performance and the Politics of Movement",
            "Lepecki · 2006",
            ""
          ]
        ],
        "k": []
      },
      {
        "c": [
          "Digital and hybrid performance",
          "Motion capture in choreography",
          "Access and inclusive performance",
          "Computational theatre research"
        ],
        "s": "TouchDesigner, Unreal Engine, MediaPipe, Isadora, Python",
        "r": [
          [
            "Theater as Data: Computational Journeys into Theater Research",
            "Escobar Varela · 2021",
            ""
          ],
          [
            "Performance in a Pandemic",
            "Bissell & Overend (eds.) · 2021",
            ""
          ]
        ],
        "k": [],
        "o": [
          "What liveness means online",
          "How to archive dance",
          "How to make theatre more accessible"
        ]
      }
    ]
  },
];
