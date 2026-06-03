export interface Subject {
  id: string;
  name: string;
  color: string;
  accentColor: string;
  topicCount: number;
}

export interface SubjectTopicGroup {
  unit: string;
  topics: string[];
}

export const SYLLABUS_DATA_VERSION = "2026-05-31-full-syllabus";

export const defaultTopics: Record<string, SubjectTopicGroup[]> = {
  "engineering-economics": [
    {
      unit: "Unit 1: Introduction (2 hours)",
      topics: [
        "1.1 Micro, macro and engineering economics (history, fundamental principle and application)",
        "1.2 Terminology related to engineering economics",
        "1.3 Economic decision and role of engineers in decision making",
        "1.4 Cash flow and cash flow diagram",
      ],
    },
    {
      unit: "Unit 2: Market Economics (3 hours)",
      topics: [
        "2.1 Market, demand, supply and relationship",
        "2.2 Elasticity, application of elasticity and government policies",
        "2.3 Externality and market inefficiency",
        "2.4 Market failure and firm behavior",
      ],
    },
    {
      unit: "Unit 3: Cost (8 hours)",
      topics: [
        "3.1 Cost classification",
        "3.1.1 Total, average, fixed, variable, and marginal costs",
        "3.1.2 Direct, indirect, and standard costs",
        "3.1.3 Cash versus book cost, manufacturing and non-manufacturing cost",
        "3.1.4 Sunk cost, opportunity cost, element of cost, life-cycle cost",
        "3.2 Cost estimation and control",
      ],
    },
    {
      unit: "Unit 4: Time Value of Money (6 hours)",
      topics: [
        "4.1 Money (type, functions and time value of money)",
        "4.2 Simple and compound interests (nominal, effective and continuous compounding)",
        "4.3 Economic equivalence",
        "4.4 Cash flow types (single, uniform, linear gradient, geometric gradient and irregular)",
      ],
    },
    {
      unit: "Unit 5: Methods of Economic Analysis (12 hours)",
      topics: [
        "5.1 Capital budgeting",
        "5.2 Minimum attractive rate of return (MARR)",
        "5.3 Economic analysis of single and multiple projects",
        "5.3.1 Payback period (simple and discounted)",
        "5.3.2 Equivalent worth (net present, annual, future and capitalized)",
        "5.3.3 Rate of return (internal and external)",
        "5.3.4 Public sector economic analysis (benefit cost analysis)",
        "5.3.5 Financial and economic analysis",
        "5.4 Weighted average cost of capital (WACC)",
        "5.5 Repeatability assumption and co-terminated assumptions",
        "5.6 Multiple investment project alternatives (dependent, independent and contingent)",
      ],
    },
    {
      unit: "Unit 6: Replacement Analysis (5 hours)",
      topics: [
        "6.1 Replacement strategies (asset life and selection of challengers over defenders)",
        "6.2 Economic service life of an asset",
        "6.3 Replacement strategy for asset (project with finite and infinite planning horizon)",
      ],
    },
    {
      unit: "Unit 7: Risk Analysis (5 hours)",
      topics: [
        "7.1 Origin of risk in projects",
        "7.2 Risk analysis of projects (sensitivity, breakeven and scenario analyses)",
        "7.3 Decision tree",
      ],
    },
    {
      unit: "Unit 8: Depreciation and Taxes (5 hours)",
      topics: [
        "8.1 Concept and terminology",
        "8.2 Depreciation calculation (straight line, declining balance, sinking fund, sum of the year digit and modified accelerated cost recovery methods)",
        "8.3 Tax and corporate income tax",
        "8.4 Economic analysis (after-tax cash flow)",
      ],
    },
    {
      unit: "Unit 9: Measurement of Nation Income (5 hours)",
      topics: [
        "9.1 Gross domestic product (components, real and nominal gross domestic product)",
        "9.2 Unemployment (measurement, job search, minimum wage law)",
        "9.3 Inflation",
        "9.3.1 Causes, effects and measurement of inflation",
        "9.3.2 Constant and current cash flow",
        "9.3.3 Equivalence calculation under inflation",
        "9.3.4 Inflation controlling measures",
        "9.4 Real and nominal exchange rates, fiscal budget and monetary policy",
        "9.5 Financial statement",
      ],
    },
    {
      unit: "Tutorial (15 hours)",
      topics: [
        "1. Cash flow diagram construction, apply and analyze it for different projects",
        "2. Problems related to market equilibrium, elasticity, and government policies",
        "3. Exercises on calculating interests, and analyze cash flows with economic equivalence",
        "4. Application of capital budgeting techniques for given cash flows",
        "5. Selection of best replacement strategies and apply risk analysis for real case",
        "6. Computation of after-tax cash flow for economic analysis",
        "7. Calculation and analysis of gross domestic product, equivalence calculations under different inflation scenarios, and real and nominal exchange rates",
        "8. Calculation of price variation and price escalation",
        "9. Summarize the fiscal budget",
      ],
    },
  ],
  "artificial-intelligence": [
    {
      unit: "Unit 1: Introduction (4 hours)",
      topics: [
        "1.1 Definition, foundation, history of AI",
        "1.2 Importance of knowledge and learning",
        "1.3 Cognition and learning (neuroscience)",
        "1.4 Human intelligence and machine intelligence",
        "1.5 AI tree: branches and interdisciplinary nature",
        "1.6 Intelligent agents and types",
        "1.7 Agentic AI",
      ],
    },
    {
      unit: "Unit 2: Problem Solving and Search (9 hours)",
      topics: [
        "2.1 Formal problem definition: states, actions, transitions, well-defined problems",
        "2.2 Constraint satisfaction problems: node consistency, path consistency, backtracking",
        "2.3 Search algorithms, strategies and evaluations",
        "2.4 Uninformed: BFS, DFS, iterative deepening",
        "2.5 Informed search: best first search, greedy search, A* algorithm",
        "2.6 Adversarial search: minimax algorithm, alpha-beta pruning",
        "2.7 Local search and optimization: hill climbing, simulated annealing",
        "2.8 Evolutionary optimization: genetic algorithm",
      ],
    },
    {
      unit: "Unit 3: Knowledge Representation and Probabilistic Reasoning (7 hours)",
      topics: [
        "3.1 Knowledge-based agent",
        "3.2 Knowledge representation techniques and issues in representation",
        "3.3 Propositional and predicate logic",
        "3.4 Semantic networks, frames and knowledge graph",
        "3.5 Review of Bayes' theorem and probabilistic reasoning",
        "3.6 Fuzzy logic: membership functions, fuzzy inference systems",
      ],
    },
    {
      unit: "Unit 4: Machine Learning Fundamentals (10 hours)",
      topics: [
        "4.1 Foundations and four pillars of machine learning",
        "4.2 Review of mathematics for machine learning",
        "4.3 Continuation optimization; unconstrained optimization, constrained optimization, convex optimization",
        "4.4 Review of machine learning pipeline",
        "4.4.1 Model development: generative versus discriminative",
        "4.4.2 Learning algorithm",
        "4.4.3 Capacity, overfitting and underfitting",
        "4.4.4 Hyperparameters and validation sets",
        "4.4.5 Estimators, bias and variance",
        "4.4.6 Review of MLE and MAP and cross entropy",
        "4.5 Supervised learning algorithm: decision tree and support vector machine",
        "4.6 Unsupervised learning algorithm: t-SNE",
        "4.7 Semi supervised and reinforcement learning",
        "4.8 Model evaluation: energy-based indicators",
      ],
    },
    {
      unit: "Unit 5: Neural Networks and Deep Learning Algorithms (8 hours)",
      topics: [
        "5.1 Neural networks: structures, activation functions and universal approximation theorem",
        "5.2 Perceptron, multilayer perceptron and backpropagation",
        "5.3 Introduction to deep learning",
        "5.4 Concepts on recurrent and generative neural networks",
      ],
    },
    {
      unit: "Unit 6: AI Applications (5 hours)",
      topics: [
        "6.1 Expert systems: characteristics, architecture, development and various applications",
        "6.2 NLP: level of analysis, challenges, modern approaches and applications",
        "6.3 Robotics and computer vision: fundamental, components and applications",
        "6.4 Sustainable AI systems",
      ],
    },
    {
      unit: "Unit 7: Emerging Trends (2 hours)",
      topics: [
        "7.1 Sequence to sequence models",
        "7.2 Federated learning",
        "7.3 Edge AI",
        "7.4 Ethics and AI: Responsible AI",
      ],
    },
    {
      unit: "Tutorial (15 hours)",
      topics: [
        "1. Design a simple agent model (vacuum cleaner, chess player)",
        "2. Formulate a route-finding problem using states, actions and transitions",
        "3. Solve the problem with uninformed strategies",
        "4. Apply the A* algorithm with the given heuristic values",
        "5. Solve the minimax tree and demonstrate alpha-beta pruning",
        "6. Solve a CSP like map coloring or mini-Sudoku",
        "7. Perform one iteration of the genetic algorithm (selection, crossover, mutation)",
        "8. Represent facts using semantic networks and frames",
        "9. Solving problems related to Bayes' theorem and fuzzy logic",
        "10. Understanding machine learning basics through model training, cross-validation and performance evaluation",
        "11. Calculation related to decision tree and support vector machine",
        "12. Model evaluation: build a confusion matrix; calculate sensitivity, specificity, precision, recall and f1-score",
        "13. Solve perceptron weight updates for a small dataset",
        "14. Derive forward and backward propagation numerically for a 2-layer NN",
        "15. Case study: identify ethical risks in real-world AI use and responsible AI in Nepal's context",
      ],
    },
    {
      unit: "Practical (45 hours)",
      topics: [
        "1. Intelligent agents and problem formulation",
        "2. Uninformed search techniques",
        "3. Informed (heuristic) search techniques",
        "4. Adversarial search and game playing",
        "5. Constraint satisfaction problems (CSP)",
        "6. Evolutionary computation (genetic algorithms)",
        "7. Knowledge representation (logic, semantic networks, frames)",
        "8. Probabilistic and fuzzy reasoning",
        "9. Machine learning pipeline and data preprocessing",
        "10. Supervised and unsupervised learning",
        "11. Neural networks and deep learning basics",
        "12. Mini project, AI applications and ethics",
      ],
    },
  ],
  "software-engineering": [
    {
      unit: "Unit 1: Introduction (4 hours)",
      topics: [
        "1.1 Software and software engineering",
        "1.2 Nature and characteristics of software",
        "1.3 Software application domains",
        "1.4 Legacy software",
        "1.5 Software crisis",
        "1.6 Software myths",
        "1.7 Software engineering practice: essence of practice, general principles",
      ],
    },
    {
      unit: "Unit 2: The Software Process (8 hours)",
      topics: [
        "2.1 Process framework and umbrella activities",
        "2.2 Traditional (plan-driven) process models",
        "2.2.1 Waterfall model and its extensions",
        "2.2.2 Incremental process model",
        "2.2.3 Evolutionary process models (prototyping, spiral)",
        "2.3 Agile and adaptive process models",
        "2.3.1 Agile manifesto and the 12 principles",
        "2.3.2 Agile versus plan-driven development",
        "2.3.3 Scrum framework (roles, artifacts, ceremonies)",
        "2.3.4 Extreme programming (XP) practices",
        "2.3.5 Lean software development",
        "2.4 Model selection considerations",
      ],
    },
    {
      unit: "Unit 3: Software Requirements Engineering (6 hours)",
      topics: [
        "3.1 Requirement engineering process",
        "3.2 SRS (structure, characteristics, users)",
        "3.3 Functional and non-functional requirements",
        "3.4 Gathering requirements using use cases modeling and scenarios",
        "3.5 Agile requirements engineering",
        "3.5.1 User stories and acceptance criteria",
        "3.5.2 Product backlog creation and prioritization",
        "3.5.3 Story mapping basics",
        "3.5.4 Continuous requirements refinement (backlog grooming)",
      ],
    },
    {
      unit: "Unit 4: Architectural Design (3 hours)",
      topics: [
        "4.1 Introductions and importance",
        "4.2 Architectural design principles",
        "4.3 Taxonomy of architectural styles",
        "4.4 Modular design, cohesion and coupling",
      ],
    },
    {
      unit: "Unit 5: System Modeling (9 hours)",
      topics: [
        "5.1 System modeling",
        "5.1.1 Need for system modeling",
        "5.1.2 Role of abstractions in managing complexity",
        "5.2 Process modeling using DFD",
        "5.3 Scenario-based analysis",
        "5.3.1 Concept of scenarios",
        "5.3.2 Use-case descriptions and diagrams",
        "5.4 Behavioral and structural modeling",
        "5.4.1 Activity diagrams",
        "5.4.2 Class-based modeling",
      ],
    },
    {
      unit: "Unit 6: Coding and Testing (5 hours)",
      topics: [
        "6.1 Coding standards and guidelines",
        "6.2 Code review",
        "6.2.1 Code walkthrough",
        "6.2.2 Code inspection",
        "6.2.3 Cleanroom technique",
        "6.3 Software testing fundamentals",
        "6.3.1 Verification and validation",
        "6.3.2 Unit testing",
        "6.3.3 Integration testing",
        "6.3.4 System testing",
        "6.3.5 Acceptance testing",
        "6.4 Black-box and white-box testing approach",
        "6.5 Agile testing practices",
        "6.5.1 Test-driven development (TDD)",
        "6.5.2 Continuous testing",
        "6.5.3 Automated unit testing basics",
        "6.5.4 Refactoring for code quality",
      ],
    },
    {
      unit: "Unit 7: Software Quality, Assurance, Maintenance (4 hours)",
      topics: [
        "7.1 Quality concepts",
        "7.2 Quality attributes",
        "7.3 Reviews, inspections and QA concepts",
        "7.4 ISO standards, CMMI levels",
        "7.5 Software maintenance and its types",
        "7.6 Maintenance effort and lifecycle considerations",
      ],
    },
    {
      unit: "Unit 8: Software Configuration Management (3 hours)",
      topics: [
        "8.1 Software configuration management",
        "8.2 Version control and continuous integration",
        "8.3 Change management process",
        "8.4 Branching strategies (Git-flow basics)",
      ],
    },
    {
      unit: "Unit 9: Recent Trends (3 hours)",
      topics: [
        "9.1 DevOps and continuous deployment pipelines",
        "9.2 Continuous integration/continuous delivery (CI/CD) in modern projects",
        "9.3 Cloud-native, microservices architectures and infrastructure as code (IaC)",
        "9.4 AI-assisted software development",
        "9.5 Low-code/no-code, green software engineering",
      ],
    },
    {
      unit: "Tutorial (15 hours)",
      topics: [
        "1. Analyze the project domain, identify challenges, and discuss software myths",
        "2. Select and justify an appropriate software process model",
        "3. Prepare preliminary SRS, including functional and non-functional requirements",
        "4. Elicit and model requirements using use cases (actors, scenarios, system boundary, diagram, and descriptions)",
        "5. Develop behavioral models (scenario identification and activity diagrams)",
        "6. Develop a structural model (class diagram)",
        "7. Propose an architectural style and apply modular design principles",
        "8. Prepare user stories and product backlog; conduct a mock sprint planning session",
        "9. Define coding standards and perform basic code review/refactoring",
        "10. Design black-box and white-box test cases",
        "11. Apply version control using git (commit, branch, merge, conflict resolution)",
        "12. Plan a basic CI/CD workflow and compile the final documentation of all artifacts",
      ],
    },
    {
      unit: "Practical (22.5 hours)",
      topics: [
        "1. Preparation and organization of software requirements specification (SRS) using standard templates",
        "2. Construction of UML diagrams (use case, activity, class, and sequence) using modeling tools",
        "3. Design of system architecture and component structure using CASE tools",
        "4. Implementation of key system modules following coding standards and best practices",
        "5. Execution of testing procedures (unit and integration) and documentation of results",
        "6. Application of version control (Git), CI/CD workflow setup, and containerization using docker",
        "7. Term project",
      ],
    },
  ],
  "simulation-modelling": [
    {
      unit: "Unit 1: Introduction to Simulation (4 hours)",
      topics: [
        "1.1 System and system environment concepts",
        "1.2 Continuous and discrete systems",
        "1.3 Types of models",
        "1.4 Model development life cycle",
        "1.5 Simulation and steps in simulation study",
        "1.6 Advantages and disadvantages of simulation",
        "1.7 Monte-Carlo simulation",
        "1.8 Discrete-event system simulation",
      ],
    },
    {
      unit: "Unit 2: Physical and Mathematical Models (4 hours)",
      topics: [
        "2.1 Differential and partial differential equations",
        "2.2 Static physical model",
        "2.3 Dynamic physical model",
        "2.4 Static mathematical models",
        "2.5 Dynamic mathematical models",
      ],
    },
    {
      unit: "Unit 3: Simulation of Continuous System (5 hours)",
      topics: [
        "3.1 Continuous system models",
        "3.2 Analog computer",
        "3.3 Analog methods",
        "3.4 Hybrid simulation",
        "3.5 Digital-analog simulators",
        "3.6 Continuous system simulation languages (CSSLs)",
        "3.7 Feedback systems",
      ],
    },
    {
      unit: "Unit 4: Simulation of Queuing System (6 hours)",
      topics: [
        "4.1 Elements of queuing system",
        "4.2 Characteristics of queuing systems",
        "4.3 Model of queuing system",
        "4.4 Types of queuing system",
        "4.5 Queuing notation (Kendall's notation)",
        "4.6 Measurement of system performance",
        "4.7 Network of queues",
        "4.8 Applications of queuing system",
      ],
    },
    {
      unit: "Unit 5: Markov Chains (3 hours)",
      topics: [
        "5.1 Key features of Markov chains",
        "5.2 Markov process with examples",
        "5.3 Applications of Markov chains",
      ],
    },
    {
      unit: "Unit 6: Random Number (10 hours)",
      topics: [
        "6.1 Properties of random numbers",
        "6.2 Generation of pseudo-random numbers",
        "6.3 Random number generation: linear and arithmetic congruential methods",
        "6.4 Tests for random numbers",
        "6.4.1 Kolmogorov-Smirnov test",
        "6.4.2 Chi-Square test",
        "6.4.3 Gap test",
        "6.4.4 Poker's method",
        "6.4.5 Testing for auto correlation",
        "6.5 Generating discrete distribution",
        "6.6 Inversion, rejection, composition and convolution",
      ],
    },
    {
      unit: "Unit 7: Verification and Validation of Simulation Models (3 hours)",
      topics: [
        "7.1 Verification and validation",
        "7.2 Verification of simulation models",
        "7.3 Calibration and validation of models",
        "7.4 Naylor and finger validation process",
        "7.5 Validation: errors",
      ],
    },
    {
      unit: "Unit 8: Analysis of Simulation Output (4 hours)",
      topics: [
        "8.1 Confidence intervals and hypothesis testing",
        "8.2 Estimation methods",
        "8.3 Simulation run statistics",
        "8.4 Replication of runs",
        "8.5 Elimination of initial bias",
      ],
    },
    {
      unit: "Unit 9: Simulation Software (3 hours)",
      topics: [
        "9.1 Simulation in Java",
        "9.2 Simulation in GPSS",
        "9.3 Simulation in Python",
        "9.4 Other simulation software",
      ],
    },
    {
      unit: "Unit 10: Simulation of Computer Systems (3 hours)",
      topics: [
        "10.1 Simulation tools",
        "10.2 High level computer: system simulation",
        "10.3 CPU simulation",
        "10.4 Memory simulation",
        "10.5 Simulation of computer networks",
      ],
    },
    {
      unit: "Tutorial (15 hours)",
      topics: [
        "1. Poisson process",
        "2. Monte Carlo simulation",
        "3. Queuing system and Markov chains",
        "4. Different methods of random number generation",
        "5. Kolmogorov-Smirnov test, Chi-square test, gap-test, poker and autocorrelation test",
        "6. Modeling continuous and discrete systems",
        "7. Simulation output analysis",
      ],
    },
    {
      unit: "Practical (22.5 hours)",
      topics: [
        "1. Simulation of the R-C amplifier circuit and mass spring damper system",
        "2. Generation of random number",
        "3. Chi-square goodness-of-fit test and Kolmogorov-Smirnov test",
        "4. Simulation of queuing system",
        "5. Simulation of Markov chain",
      ],
    },
  ],
  "elective-2": [
    {
      unit: "Unit 1: Introduction to Algorithm Analysis (5 hours)",
      topics: [
        "1.1 Algorithm and its properties, RAM model, time and space complexity, detailed analysis of algorithms, concept of aggregate analysis",
        "1.2 Asymptotic notations (Big-O, Big-Theta and Big-Omega), their geometrical interpretations and examples",
        "1.3 Concept of best case, average case and worst case performance of an algorithm",
        "1.4 Modeling algorithms by recurrence relation",
        "1.5 Solving recurrence relation for evaluating computational complexity",
        "1.5.1 Recursion tree method",
        "1.5.2 Substitution method",
        "1.5.3 Using master's theorem",
      ],
    },
    {
      unit: "Unit 2: Iterative and Numeric Algorithms (8 hours)",
      topics: [
        "2.1 Algorithm for GCD and Fibonacci number",
        "2.2 Sequential search",
        "2.3 Review of bubble sort, selection sort, and insertion sort algorithms",
        "2.4 Number theoretic notations",
        "2.5 Euclid's and Extended Euclid's algorithms",
        "2.6 Solving modular linear equations using Chinese remainder theorem",
        "2.7 Fermat's theorem",
        "2.8 Miller-Rabin randomized primality test and algorithm",
      ],
    },
    {
      unit: "Unit 3: Divide and Conquer Algorithms (8 hours)",
      topics: [
        "3.1 Binary search, min max finding algorithm",
        "3.2 Analysis of sorting algorithms",
        "3.2.1 Merge sort",
        "3.2.2 Heap sort",
        "3.2.3 Quick sort",
        "3.2.4 Randomized quick sort",
        "3.3 Order statistics",
        "3.3.1 Selection in expected linear time",
        "3.3.2 Selection in worst case linear time",
      ],
    },
    {
      unit: "Unit 4: Greedy Algorithms (7 hours)",
      topics: [
        "4.1 Basic concepts",
        "4.2 Fractional knapsack problem",
        "4.3 Job sequencing with deadlines",
        "4.4 Analysis of minimum spanning trees related algorithms",
        "4.5 Analysis of single source shortest path algorithm",
      ],
    },
    {
      unit: "Unit 5: Dynamic Programming (8 hours)",
      topics: [
        "5.1 Basic concepts",
        "5.2 All pair shortest path algorithm",
        "5.3 Travelling salesperson problem",
        "5.4 String editing",
        "5.5 0/1 knapsack problem using dynamic programming",
        "5.6 Matrix chain multiplication",
        "5.7 Flow shop scheduling",
      ],
    },
    {
      unit: "Unit 6: Backtracking Techniques (4 hours)",
      topics: [
        "6.1 Basic concepts",
        "6.2 The N-Queen problem",
        "6.3 Sum of subsets",
        "6.4 Graph coloring",
        "6.5 Hamiltonian cycles",
        "6.6 0/1 knapsack problem using backtracking approach",
      ],
    },
    {
      unit: "Unit 7: NP-Hard and NP-Complete Problems (5 hours)",
      topics: [
        "7.1 Basic concepts",
        "7.2 Cook's theorem",
        "7.3 NP-Hard graph problems",
        "7.4 NP-Hard scheduling problems",
        "7.5 NP-Hard code generation problems",
        "7.6 Simplified NP-hard problems",
        "7.7 Approximation algorithms: approximation, polynomial time approximation scheme, probabilistically good algorithms",
        "7.8 Vertex cover problem, subset sum problem",
      ],
    },
    {
      unit: "Tutorial (30 hours)",
      topics: [
        "1. Algorithm analysis",
        "2. Iterative and numeric algorithms",
        "3. Divide and conquer algorithms",
        "4. Greedy algorithms",
        "5. Dynamic programming",
        "6. Backtracking techniques",
        "7. NP-Hard and NP-complete problems",
      ],
    },
    {
      unit: "Practical (15 hours)",
      topics: [
        "1. Implementation and complexity analysis of iterative, numeric and recursive algorithms",
        "2. Implementation and complexity analysis of greedy algorithms",
        "3. Implementation and complexity analysis of algorithms involving divide and conquer strategy",
        "4. Implementation and complexity analysis of algorithms based on dynamic programming",
        "5. Implementation and complexity analysis of algorithms using backtracking concept",
      ],
    },
  ],
};

export const subjects: Subject[] = [
  {
    id: "engineering-economics",
    name: "Engineering Economics",
    color: "from-yellow-600 to-amber-600",
    accentColor: "#F5C775",
    topicCount: countTopics("engineering-economics"),
  },
  {
    id: "artificial-intelligence",
    name: "Artificial Intelligence",
    color: "from-purple-600 to-violet-600",
    accentColor: "#7C6FFF",
    topicCount: countTopics("artificial-intelligence"),
  },
  {
    id: "software-engineering",
    name: "Software Engineering",
    color: "from-green-600 to-emerald-600",
    accentColor: "#3EE0A0",
    topicCount: countTopics("software-engineering"),
  },
  {
    id: "simulation-modelling",
    name: "Simulation & Modelling",
    color: "from-blue-600 to-cyan-600",
    accentColor: "#60BFFF",
    topicCount: countTopics("simulation-modelling"),
  },
  {
    id: "elective-2",
    name: "Analysis of Algorithms",
    color: "from-red-600 to-pink-600",
    accentColor: "#FF7C7C",
    topicCount: countTopics("elective-2"),
  },
];

function countTopics(subjectId: string) {
  return defaultTopics[subjectId]?.reduce(
    (sum, unit) => sum + unit.topics.length,
    0
  ) ?? 0;
}
