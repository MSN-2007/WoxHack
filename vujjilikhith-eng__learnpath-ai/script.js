// =====================================
// LEARNPATH AI - MAIN JAVASCRIPT
// =====================================

// 1. CONCEPTS AND PREREQUISITES

const concepts = [
  { id: "basics", name: "Programming Basics", prerequisites: [] },
  { id: "arrays", name: "Arrays", prerequisites: ["basics"] },
  { id: "pointers", name: "Pointers", prerequisites: ["basics"] },
  { id: "recursion", name: "Recursion", prerequisites: ["basics"] },
  { id: "linked", name: "Linked Lists", prerequisites: ["pointers", "arrays"] },
  { id: "stacks", name: "Stacks", prerequisites: ["linked"] },
  { id: "queues", name: "Queues", prerequisites: ["linked"] },
  { id: "trees", name: "Trees", prerequisites: ["linked", "recursion"] },
];

// 2. INITIAL STUDENT SCORES

const initialScores = {
  basics: 90,
  arrays: 90,
  pointers: 30,
  recursion: 45,
  linked: 40,
  stacks: 50,
  queues: 75,
  trees: 35,
};

let scores = JSON.parse(localStorage.getItem("learnpathScores")) || {
  ...initialScores,
};

function saveProgress() {
  localStorage.setItem("learnpathScores", JSON.stringify(scores));
}

// 3. IDENTIFY CONCEPT PERFORMANCE

function getStatus(score) {
  if (score >= 80) return "Strong";
  if (score >= 60) return "Needs Improvement";
  return "Weak";
}

// 4. UPDATE DASHBOARD STATISTICS

function updateDashboard() {
  let strong = 0;
  let weak = 0;
  let total = 0;

  Object.values(scores).forEach((score) => {
    total += score;

    if (score >= 80) strong++;
    if (score < 60) weak++;
  });

  let average = Math.round(total / concepts.length);

  document.getElementById("totalConcepts").textContent = concepts.length;

  document.getElementById("strongConcepts").textContent = strong;

  document.getElementById("weakConcepts").textContent = weak;

  document.getElementById("averageScore").textContent = average + "%";
}

// 5. CREATE QUIZ DROPDOWN

function createTopicOptions() {
  const select = document.getElementById("topic");

  select.innerHTML = "";

  concepts.forEach((concept) => {
    let option = document.createElement("option");

    option.value = concept.id;
    option.textContent = concept.name;

    select.appendChild(option);
  });
}

// 6. CREATE DEPENDENCY GRAPH

let cy;

function createGraph() {
  const nodes = concepts.map((concept) => ({
    data: {
      id: concept.id,
      label: concept.name,
      score: scores[concept.id],
    },
  }));

  const edges = [];

  concepts.forEach((concept) => {
    concept.prerequisites.forEach((prerequisite) => {
      edges.push({
        data: {
          source: prerequisite,
          target: concept.id,
        },
      });
    });
  });

  if (cy) {
    cy.destroy();
  }

  cy = cytoscape({
    container: document.getElementById("graph"),

    elements: {
      nodes: nodes,
      edges: edges,
    },

    style: [
      {
        selector: "node",
        style: {
          label: "data(label)",
          "text-wrap": "wrap",
          "text-max-width": "100px",
          "text-valign": "center",
          "text-halign": "center",
          "font-size": "11px",
          "font-weight": "bold",
          color: "#ffffff",
          width: "105px",
          height: "55px",
          shape: "round-rectangle",
          "background-color": "#dc2626",
          "border-width": 2,
          "border-color": "#ffffff",
        },
      },

      {
        selector: "edge",
        style: {
          width: 2,
          "line-color": "#94a3b8",
          "target-arrow-color": "#64748b",
          "target-arrow-shape": "triangle",
          "curve-style": "bezier",
        },
      },

      {
        selector: "node:selected",
        style: {
          "border-color": "#2563eb",
          "border-width": 5,
        },
      },
    ],

    layout: {
      name: "breadthfirst",
      directed: true,
      spacingFactor: 1.3,
      padding: 30,
    },

    minZoom: 0.5,
    maxZoom: 2,
  });

  // Set node colors based on performance

  cy.nodes().forEach((node) => {
    const score = scores[node.id()];

    let color;

    if (score >= 80) {
      color = "#16a34a";
    } else if (score >= 60) {
      color = "#d69e16";
    } else {
      color = "#dc2626";
    }

    node.style("background-color", color);
  });

  // Show details when student clicks a concept

  cy.on("tap", "node", function (event) {
    const id = event.target.id();

    showTopicDetails(id);
  });
}

// 7. SHOW SELECTED CONCEPT DETAILS

function showTopicDetails(id) {
  const concept = concepts.find((item) => item.id === id);

  const score = scores[id];

  const prerequisites = concept.prerequisites.length
    ? concept.prerequisites
        .map((p) => concepts.find((c) => c.id === p).name)
        .join(", ")
    : "No prerequisites";

  document.getElementById("topicDetails").innerHTML = `
        <h3>${concept.name}</h3>
        <p><b>Quiz Score:</b> ${score}%</p>
        <p><b>Status:</b> ${getStatus(score)}</p>
        <p><b>Prerequisites:</b> ${prerequisites}</p>
    `;
}

// 8. FIND ALL WEAK PREREQUISITES

function getPrerequisitePath(id, visited = new Set()) {
  if (visited.has(id)) return [];

  visited.add(id);

  const concept = concepts.find((item) => item.id === id);

  let path = [];

  concept.prerequisites.forEach((prerequisite) => {
    path = path.concat(getPrerequisitePath(prerequisite, visited));
  });

  // Recommend concepts that need revision

  if (scores[id] < 80) {
    path.push(id);
  }

  return path;
}

// 9. GENERATE PERSONALIZED RECOMMENDATIONS

function generateRecommendations() {
  const container = document.getElementById("recommendations");

  container.innerHTML = "";

  const weakConcepts = concepts
    .filter((concept) => scores[concept.id] < 60)
    .sort((a, b) => scores[a.id] - scores[b.id]);

  if (weakConcepts.length === 0) {
    container.innerHTML = `
            <div class="recommendation">
                <h3>🎉 Excellent Performance!</h3>
                <p>You have no concepts below 60%.
                Keep practising to improve your scores.</p>
            </div>
        `;

    return;
  }

  let recommended = new Set();

  weakConcepts.forEach((concept) => {
    const path = getPrerequisitePath(concept.id);

    path.forEach((id) => recommended.add(id));
  });

  let step = 1;

  recommended.forEach((id) => {
    const concept = concepts.find((c) => c.id === id);

    const score = scores[id];

    const isWeak = score < 60;

    const card = document.createElement("div");

    card.className = "recommendation";

    card.innerHTML = `
            <h3>
                ${step}. ${concept.name}
            </h3>

            <p>
                Current Score: ${score}%
            </p>

            <p>
                ${
                  isWeak
                    ? "⚠️ Weak concept. Revise this topic first."
                    : "📘 Strengthen this prerequisite concept."
                }
            </p>

            <small>
                ${isWeak ? "Priority: High" : "Priority: Foundation revision"}
            </small>
        `;

    container.appendChild(card);

    step++;
  });
}

// 10. UPDATE SCORES AFTER QUIZ

document
  .getElementById("quizForm")
  .addEventListener("submit", function (event) {
    event.preventDefault();

    const topic = document.getElementById("topic").value;

    const score = Number(document.getElementById("score").value);

    if (!Number.isFinite(score) || score < 0 || score > 100) {
      return;
    }

    scores[topic] = score;

    saveProgress();

    updateDashboard();

    createGraph();

    generateRecommendations();

    const name = concepts.find((concept) => concept.id === topic).name;

    document.getElementById("quizMessage").textContent =
      `${name} updated successfully! New score: ${score}%`;

    document.getElementById("score").value = "";
  });

// 11. RESET DEMO PROGRESS

document.getElementById("resetProgress").addEventListener("click", function () {
  if (confirm("Reset all demo scores?")) {
    scores = { ...initialScores };

    saveProgress();

    updateDashboard();

    createGraph();

    generateRecommendations();

    document.getElementById("quizMessage").textContent =
      "Demo progress has been reset.";

    document.getElementById("topicDetails").textContent =
      "Select a concept in the graph to see its details.";
  }
});

// 12. START APPLICATION

function startApplication() {
  createTopicOptions();

  updateDashboard();

  createGraph();

  generateRecommendations();
}

startApplication();

// =====================================
// LEARNPATH AI - REAL MCQ QUIZ SYSTEM
// =====================================

// 1. QUESTION BANK

const questionBank = {
  pointers: [
    {
      question: "What does a pointer store?",
      options: ["A character", "Memory address", "A loop", "A function name"],
      answer: 1,
    },
    {
      question:
        "Which operator is used to access the value at a pointer address in C?",
      options: ["&", "*", "%", "#"],
      answer: 1,
    },
  ],

  arrays: [
    {
      question: "What is the index of the first element in a C array?",
      options: ["1", "0", "-1", "2"],
      answer: 1,
    },
    {
      question:
        "Which data structure stores elements in contiguous memory locations?",
      options: ["Tree", "Graph", "Array", "Linked List"],
      answer: 2,
    },
  ],

  linked: [
    {
      question: "What does a node in a singly linked list contain?",
      options: [
        "Only data",
        "Data and next pointer",
        "Only an address",
        "Only an index",
      ],
      answer: 1,
    },
    {
      question: "What is the last node's next pointer in a singly linked list?",
      options: ["Head", "Zero index", "NULL", "Previous node"],
      answer: 2,
    },
  ],

  recursion: [
    {
      question: "What is a base case in recursion?",
      options: ["A stopping condition", "A loop", "A variable", "A pointer"],
      answer: 0,
    },
    {
      question:
        "Which data structure is commonly used to manage recursive function calls?",
      options: ["Queue", "Stack", "Array", "Graph"],
      answer: 1,
    },
  ],

  stacks: [
    {
      question: "Which principle does a stack follow?",
      options: ["FIFO", "LIFO", "Random", "None"],
      answer: 1,
    },
    {
      question: "Which operation removes an element from a stack?",
      options: ["Push", "Pop", "Insert", "Enqueue"],
      answer: 1,
    },
  ],

  queues: [
    {
      question: "Which principle does a queue follow?",
      options: ["LIFO", "FIFO", "Random", "None"],
      answer: 1,
    },
    {
      question: "Which operation adds an element to a queue?",
      options: ["Pop", "Delete", "Enqueue", "Peek"],
      answer: 2,
    },
  ],

  trees: [
    {
      question: "What is the topmost node of a tree called?",
      options: ["Leaf", "Root", "Child", "Edge"],
      answer: 1,
    },
    {
      question: "A node with no children is called?",
      options: ["Root", "Parent", "Leaf", "Sibling"],
      answer: 2,
    },
  ],

  basics: [
    {
      question: "Which of these is a programming language?",
      options: ["HTML", "C", "CSS", "HTTP"],
      answer: 1,
    },
    {
      question: "What is a variable used for?",
      options: [
        "Storing data",
        "Drawing images",
        "Connecting networks",
        "Deleting programs",
      ],
      answer: 0,
    },
  ],
};

// 2. START QUIZ

let currentQuiz = [];

document.getElementById("startQuiz").addEventListener("click", function () {
  const topic = document.getElementById("quizTopic").value;

  currentQuiz = questionBank[topic];

  const area = document.getElementById("quizArea");

  document.getElementById("quizResult").innerHTML = "";

  area.innerHTML = "";

  currentQuiz.forEach((q, index) => {
    const card = document.createElement("div");

    card.className = "question-card";

    const heading = document.createElement("h3");

    heading.textContent = index + 1 + ". " + q.question;

    card.appendChild(heading);

    q.options.forEach((option, optionIndex) => {
      const label = document.createElement("label");

      label.className = "answer-option";

      const radio = document.createElement("input");

      radio.type = "radio";
      radio.name = "question" + index;
      radio.value = optionIndex;

      label.appendChild(radio);

      label.appendChild(document.createTextNode(option));

      card.appendChild(label);
    });

    area.appendChild(card);
  });

  const submit = document.createElement("button");

  submit.id = "submitQuiz";
  submit.textContent = "Submit Quiz";

  submit.addEventListener("click", submitQuiz);

  area.appendChild(submit);
});

// 3. CHECK ANSWERS AND CALCULATE SCORE

function submitQuiz() {
  let correct = 0;

  currentQuiz.forEach((q, index) => {
    const selected = document.querySelector(
      'input[name="question' + index + '"]:checked',
    );

    if (selected && Number(selected.value) === q.answer) {
      correct++;
    }
  });

  const percentage = Math.round((correct / currentQuiz.length) * 100);

  const topic = document.getElementById("quizTopic").value;

  // Update student performance

  scores[topic] = percentage;

  // Save updated score

  saveProgress();

  // Refresh dashboard

  updateDashboard();

  createGraph();

  generateRecommendations();

  // Display result

  document.getElementById("quizResult").innerHTML = `
        <div class="recommendation">
            <h3>🎉 Quiz Completed!</h3>

            <p>Correct Answers: ${correct}/${currentQuiz.length}</p>

            <p>Your Score: ${percentage}%</p>

            <p>Performance: ${getStatus(percentage)}</p>

            <p>
                ${
                  percentage >= 80
                    ? "Excellent work! You understand this concept well."
                    : "Keep practising! Review the recommended prerequisites."
                }
            </p>
        </div>
    `;

  document
    .getElementById("quizArea")
    .querySelectorAll("input")
    .forEach((input) => (input.disabled = true));

  document.getElementById("submitQuiz").disabled = true;
}
