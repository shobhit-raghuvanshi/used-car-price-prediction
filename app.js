const API_BASE_URL = "http://localhost:8000";

const FALLBACK_OPTIONS = {
  brand: [
    "Audi", "BMW", "Chevrolet", "Ford", "Honda", "Hyundai",
    "Kia", "Lexus", "Mercedes-Benz", "Nissan", "Porsche", "Toyota", "Volkswagen"
  ],
  fuel_type: ["gasoline", "hybrid", "diesel", "electric", "other"],
  transmission: ["A/T", "M/T", "CVT", "OTHER"],
  accident: [
    { label: "None reported", value: 0 },
    { label: "At least 1 accident or damage reported", value: 1 }
  ],
  clean_title: [
    { label: "Yes", value: 1 },
    { label: "No", value: 0 }
  ]
};

const form = document.getElementById("prediction-form");
const submitBtn = document.getElementById("submit-btn");
const resultBox = document.getElementById("result-box");

function populateStringSelect(selectEl, items, defaultValue = "") {
  selectEl.innerHTML = "";
  items.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = item;
    opt.textContent = item;
    if (item === defaultValue) {
      opt.selected = true;
    }
    selectEl.appendChild(opt);
  });
}

function populateObjectSelect(selectEl, items, defaultValue) {
  selectEl.innerHTML = "";
  items.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = String(item.value);
    opt.textContent = item.label;
    if (item.value === defaultValue) {
      opt.selected = true;
    }
    selectEl.appendChild(opt);
  });
}

async function loadDropdownOptions() {
  let options = FALLBACK_OPTIONS;

  try {
    const res = await fetch(`${API_BASE_URL}/options`);
    if (res.ok) {
      const data = await res.json();
      options = {
        brand: data.brand?.length ? data.brand : FALLBACK_OPTIONS.brand,
        fuel_type: data.fuel_type?.length ? data.fuel_type : FALLBACK_OPTIONS.fuel_type,
        transmission: data.transmission?.length ? data.transmission : FALLBACK_OPTIONS.transmission,
        accident: data.accident?.length ? data.accident : FALLBACK_OPTIONS.accident,
        clean_title: data.clean_title?.length ? data.clean_title : FALLBACK_OPTIONS.clean_title,
      };
    }
  } catch {
    // Fall back to default options if backend isn't reachable yet
  }

  populateStringSelect(document.getElementById("brand"), options.brand, "Hyundai");
  populateStringSelect(document.getElementById("fuel_type"), options.fuel_type, "gasoline");
  populateStringSelect(document.getElementById("transmission"), options.transmission, "A/T");
  populateObjectSelect(document.getElementById("accident"), options.accident, 0);
  populateObjectSelect(document.getElementById("clean_title"), options.clean_title, 1);
}

function showError(message) {
  resultBox.className = "result error";
  resultBox.innerHTML = `<strong>Error:</strong> ${message}`;
  resultBox.classList.remove("hidden");
}

function showPrediction(price) {
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(price);

  resultBox.className = "result";
  resultBox.innerHTML = `
    <div class="price-label">Estimated Used Car Price</div>
    <div class="price-value">${formatted}</div>
  `;
  resultBox.classList.remove("hidden");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  resultBox.classList.add("hidden");

  const formData = new FormData(form);
  const payload = {
    brand: String(formData.get("brand") || "").trim(),
    model_year: Number(formData.get("model_year")),
    mileage: Number(formData.get("mileage")),
    fuel_type: String(formData.get("fuel_type")),
    transmission: String(formData.get("transmission")),
    accident: Number(formData.get("accident")),
    clean_title: Number(formData.get("clean_title")),
    hp: Number(formData.get("hp")),
    engine_displacement: Number(formData.get("engine_displacement")),
  };

  if (!payload.brand) {
    showError("Please select a brand.");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Predicting...";

  try {
    const res = await fetch(`${API_BASE_URL}/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      const detail = Array.isArray(data.detail)
        ? data.detail.map((d) => d.msg).join(", ")
        : data.detail || "Failed to get prediction.";
      showError(detail);
      return;
    }

    showPrediction(data.predicted_price);
  } catch (err) {
    showError(`Could not connect to backend at ${API_BASE_URL}. (${err.message})`);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Predict Price";
  }
});

form.addEventListener("reset", () => {
  setTimeout(() => {
    loadDropdownOptions();
    resultBox.classList.add("hidden");
  }, 0);
});

loadDropdownOptions();