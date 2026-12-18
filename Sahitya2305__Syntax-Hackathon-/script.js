
const startButton = document.getElementById("startButton");
const enterCrimeScene = document.getElementById("enterCrimeScene");

const mainContent = document.querySelector(".main-content");
const briefing = document.getElementById("briefing");
const crimeScene = document.getElementById("crimeScene");
const footer = document.querySelector(".footer");

// MOVE TO CASE BRIEFING

startButton.addEventListener("click", function () {

    mainContent.classList.add("hidden");
    briefing.classList.remove("hidden");
    footer.classList.add("hidden");

    window.scrollTo(0, 0);

});

// ENTER THE CRIME SCENE

enterCrimeScene.addEventListener("click", function () {

    briefing.classList.add("hidden");
    crimeScene.classList.remove("hidden");

    window.scrollTo(0, 0);

});

// CLUE INFORMATION

const clues = {

    watch: {
        title: "The Broken Watch",
        description:
            "A silver pocket watch was discovered beside the fireplace. Its hands stopped at exactly 12:00 AM. The glass is cracked, but the watch appears to have stopped before midnight."
    },

    photo: {
        title: "The Torn Photograph",
        description:
            "An old photograph was found beneath Alexander's desk. Three people are visible, but a fourth person appears to have been deliberately torn out of the picture."
    },

    letter: {
        title: "The Secret Letter",
        description:
            "A handwritten letter was discovered inside a locked drawer. It contains a short message: 'Tonight, everything changes. Make sure nobody finds out.'"
    }

};

let selectedClue = null;

let collectedClues = [];

const clueCards = document.querySelectorAll(".clue-card");

const evidencePlaceholder =
    document.getElementById("evidencePlaceholder");

const evidenceDetails =
    document.getElementById("evidenceDetails");

const evidenceTitle =
    document.getElementById("evidenceTitle");

const evidenceDescription =
    document.getElementById("evidenceDescription");

const collectButton =
    document.getElementById("collectClue");

const clueCount =
    document.getElementById("clueCount");

const progressBar =
    document.getElementById("progressBar");

const progressText =
    document.getElementById("progressText");

// SELECT A CLUE

clueCards.forEach(function (card) {

    card.addEventListener("click", function () {

        selectedClue = card.dataset.clue;

        const clue = clues[selectedClue];

        evidencePlaceholder.classList.add("hidden");
        evidenceDetails.classList.remove("hidden");

        evidenceTitle.textContent = clue.title;

        evidenceDescription.textContent =
            clue.description;

        clueCards.forEach(function (item) {
            item.classList.remove("selected");
        });

        card.classList.add("selected");

        if (collectedClues.includes(selectedClue)) {
            collectButton.textContent = "EVIDENCE COLLECTED ✓";
            collectButton.disabled = true;
        } else {
            collectButton.textContent = "COLLECT EVIDENCE +";
            collectButton.disabled = false;
        }

    });

});

// COLLECT EVIDENCE

collectButton.addEventListener("click", function () {

    if (!selectedClue) return;

    if (collectedClues.includes(selectedClue)) return;

    collectedClues.push(selectedClue);

    const selectedCard = document.querySelector(
        `[data-clue="${selectedClue}"]`
    );

    selectedCard.classList.add("collected");

    collectButton.textContent = "EVIDENCE COLLECTED ✓";
    collectButton.disabled = true;

    updateProgress();

});

// UPDATE PROGRESS

function updateProgress() {

    const total = collectedClues.length;

    const percentage = (total / 3) * 100;

    clueCount.textContent = total + " / 3 COLLECTED";

    progressBar.style.width = percentage + "%";

    progressText.textContent =
        total + " of 3 clues collected";

    if (total === 3) {
        progressText.textContent =
            "All clues collected! Investigation updated.";
    }
const continueButton = document.getElementById("continueSuspects");

if (total === 3) {
    continueButton.classList.remove("hidden");
}
}

// MOVE FROM CRIME SCENE TO SUSPECT INVESTIGATION

const suspectsScreen = document.getElementById("suspectsScreen");
const interrogationPanel = document.getElementById("interrogationPanel");

const suspectName = document.getElementById("suspectName");
const suspectRole = document.getElementById("suspectRole");
const suspectStatement = document.getElementById("suspectStatement");

const responseBox = document.getElementById("responseBox");
const suspectResponse = document.getElementById("suspectResponse");

const closeInterrogation = document.getElementById("closeInterrogation");
const interviewCount = document.getElementById("interviewCount");


// SUSPECT INFORMATION

const suspectData = {

    victoria: {
        name: "Victoria Ravenwood",
        role: "Wife of Alexander Ravenwood",

        statement:
            "I was in my bedroom that night. Alexander and I had our disagreements, but I would never hurt him.",

        answers: {
            where:
                "I went upstairs around 11:40 PM. I heard a loud noise from downstairs, but I didn't leave my room.",

            victim:
                "Alexander was distant lately. We had been arguing about his business, but I still cared about him.",

            evidence:
                "I recognize that photograph. It was taken at a private business dinner. Sebastian was there that evening."
        }
    },

    sebastian: {
        name: "Sebastian Cole",
        role: "Business partner of Alexander",

        statement:
            "I left the mansion before midnight. I had no reason to stay. Alexander was my business partner, nothing more.",

        answers: {
            where:
                "I left around 11:30 PM. I was already on my way home when midnight arrived.",

            victim:
                "Alexander and I built our company together. Recently, he started questioning some financial records. It was business, nothing personal.",

            evidence:
                "I don't know anything about that letter. I certainly didn't arrange to meet Alexander in his study that night."
        }
    },

    ethan: {
        name: "Ethan Blake",
        role: "Personal assistant to Alexander",

        statement:
            "I was working in the office throughout the evening. Mr. Ravenwood asked me to organize some documents.",

        answers: {
            where:
                "I was in the office. I heard footsteps near the study around 11:50 PM, but I didn't investigate.",

            victim:
                "Mr. Ravenwood trusted me with his schedule and private documents. I worked for him for four years.",

            evidence:
                "I saw Mr. Cole near the study that evening. I thought he had already left, so I didn't think much of it."
        }
    }

};


// TRACK INTERVIEWS

let interviewedSuspects = [];


// OPEN SUSPECT INTERROGATION

document.querySelectorAll(".interrogate-btn").forEach(function(button) {

    button.addEventListener("click", function() {

        const id = button.dataset.suspect;
        const suspect = suspectData[id];

        suspectName.textContent = suspect.name;
        suspectRole.textContent = suspect.role;
        suspectStatement.textContent = suspect.statement;

        responseBox.classList.add("hidden");

        interrogationPanel.classList.remove("hidden");

        if (!interviewedSuspects.includes(id)) {
            interviewedSuspects.push(id);
        }

        interviewCount.textContent =
            interviewedSuspects.length + " / 3 INTERVIEWED";
            if (interviewedSuspects.length === 3) {

    document.getElementById("continueEvidence")
        .classList.remove("hidden");

}

        interrogationPanel.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        // Store which suspect is currently being questioned
        interrogationPanel.dataset.currentSuspect = id;

    });

});


// ASK QUESTIONS

document.querySelectorAll(".question-btn").forEach(function(button) {

    button.addEventListener("click", function() {

        const id = interrogationPanel.dataset.currentSuspect;

        const question = button.dataset.question;

        const answer = suspectData[id].answers[question];

        suspectResponse.textContent = answer;

        responseBox.classList.remove("hidden");

    });

});


// RETURN TO SUSPECT PROFILES

closeInterrogation.addEventListener("click", function() {

    interrogationPanel.classList.add("hidden");

    responseBox.classList.add("hidden");

    document.querySelector(".suspects-heading").scrollIntoView({
        behavior: "smooth"
    });

});

// CONTINUE TO SUSPECT INVESTIGATION

document.getElementById("continueSuspects").addEventListener("click", function() {

    crimeScene.classList.add("hidden");

    suspectsScreen.classList.remove("hidden");

    window.scrollTo(0, 0);

});

// OPEN THE FINAL EVIDENCE BOARD

const continueEvidence =
    document.getElementById("continueEvidence");

const evidenceBoard =
    document.getElementById("evidenceBoard");

continueEvidence.addEventListener("click", function() {

    suspectsScreen.classList.add("hidden");

    evidenceBoard.classList.remove("hidden");

    window.scrollTo(0, 0);

});


// FINAL ACCUSATION

const accusationButtons =
    document.querySelectorAll(".accuse-btn");

const accusationResult =
    document.getElementById("accusationResult");

const resultLabel =
    document.getElementById("resultLabel");

const resultTitle =
    document.getElementById("resultTitle");

const resultDescription =
    document.getElementById("resultDescription");

accusationButtons.forEach(function(button) {

    button.addEventListener("click", function() {

        const accused = button.dataset.accuse;

        accusationResult.classList.remove("hidden");

        if (accused === "sebastian") {

            resultLabel.textContent = "CASE SOLVED";

            resultTitle.textContent =
                "SEBASTIAN COLE IS THE CULPRIT.";

            resultDescription.textContent =
                "You uncovered the contradiction. Sebastian claimed he left the mansion at 11:30 PM, but Ethan saw him near the study at 11:50 PM. His alibi does not match the evidence. Your investigation has exposed his lie.";

            accusationResult.style.borderColor = "#a9c493";

        } else {

            resultLabel.textContent = "INVESTIGATION INCONCLUSIVE";

            resultTitle.textContent =
                "THE WRONG SUSPECT.";

            resultDescription.textContent =
                "Your accusation does not match the strongest contradiction in the case. Revisit the evidence and compare the suspects' statements before making another accusation.";

            accusationResult.style.borderColor = "#b94a3c";

        }

        accusationResult.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

    });

});


// RESTART THE CASE

document.getElementById("restartGame").addEventListener("click", function() {

    window.location.reload();

});
