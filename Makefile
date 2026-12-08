.PHONY: setup dev samples capture clean

PY ?= python3

setup:
	@test -f .env || cp .env.example .env
	$(PY) -m venv backend/.venv
	backend/.venv/bin/pip install -q -r backend/requirements.txt
	cd frontend && npm install
	npm install

dev:
	npm run dev

# Re-render the synthetic mock assets in frontend/public/samples
samples:
	cd backend && .venv/bin/python scripts/make_samples.py

# Replace the mock assets with the outputs of a real run: make capture RUN=run_xxx
capture:
	cd backend && .venv/bin/python scripts/capture_samples.py $(RUN)

clean:
	rm -rf backend/data
