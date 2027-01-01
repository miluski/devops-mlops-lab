---
name: testing
description: How to write tests that prove a spec's acceptance criteria. Use when writing or judging tests.
---
# Testing

- Test behavior through the public surface: HTTP for services, rendered UI for microfrontends. Unit-test domain rules directly only when they have many cases.
- One behavior per test. The name says what should happen.
- Cover the error and edge cases in the spec, not only the happy path.
- Fake only what crosses a service boundary or the clock. Never mock the code under test.
- Assert on results a user or caller can see, not on internal calls.
- Backend: pytest with FastAPI's `TestClient` and a fresh SQLite database per test.
- Frontend: Testing Library, querying by role and label.
- No sleeps, real network calls, shared state or dependence on order.
- Generate secret-looking values at test time, so the secret scan stays clean.
- Before finishing, ask of each test: which bug would make this fail? If none, delete it before you commit it.
