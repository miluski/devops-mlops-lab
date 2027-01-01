# devops-mlops-lab

A hands-on lab for learning DevOps, GitOps and MLOps on a realistic distributed application. Everything runs locally on a [kind](https://kind.sigs.k8s.io/) cluster.

The lab has two halves with opposite rules:

| Part | Who writes it | Why |
|---|---|---|
| **Platform:** Dockerfiles, CI/CD, Kubernetes, GitOps, monitoring, MLOps | Me, by hand, using official docs. AI helps with syntax only. | To really learn these skills |
| **Application:** microservices and microfrontends | AI agents in a full agentic loop: they plan, write, test and fix the code | To practise agentic development and get a realistic system to operate |

> **Status:** early stage. Setup steps will appear here once the cluster setup is ready.

## How it works

```mermaid
flowchart LR
    agents[AI agents] -->|application code| repo[Git repository]
    me[Me] -->|platform code| repo
    repo --> ci[GitHub Actions]
    ci -->|push image| ghcr[GHCR]
    ci -->|update image version| repo
    repo -->|sync| argocd

    subgraph cluster[Local kind cluster]
        argocd[Argo CD] -->|deploy| app[Microservices and microfrontends]
        prometheus[Prometheus] -->|scrape metrics| app
        grafana[Grafana] -->|query| prometheus
    end

    ghcr -->|pull image| app
```

Git is the only way to change what runs in the cluster. CI never talks to the cluster directly.

## What I'm learning

- [ ] **Kubernetes:** run a distributed application with networking, storage, configuration and security
- [ ] **GitOps:** set up Argo CD on the local kind cluster and deploy everything from Git
- [ ] **Deployment strategies:** release new versions with rolling updates, blue-green and canary, and roll back safely
- [ ] **Observability:** collect metrics with Prometheus, build Grafana dashboards and set up alerts
- [ ] **Scalability:** scale services automatically under load and prove it with load tests
- [ ] **CI/CD:** test every change, build images and publish them to GitHub Container Registry
- [ ] **MLOps:** train, version, deploy and monitor a model on the same platform
- [ ] **Agentic development:** have AI agents build microservices and microfrontends from start to finish

The step-by-step tasks are in [EXERCISES.md](EXERCISES.md).

## Tech stack

| Area | Tools |
|---|---|
| Cluster | Docker, kind, Kubernetes |
| GitOps | Argo CD |
| CI/CD | GitHub Actions, GitHub Container Registry |
| Observability | Prometheus, Grafana |

## Repository structure

```text
app/                 microservices and microfrontends (written by AI agents)
ml/                  data, training and evaluation
deploy/              Kubernetes manifests
gitops/              Argo CD applications
infra/               kind cluster configuration
notes/               what I built, what broke and what I learned
.github/workflows/   CI/CD pipelines
```

## Rules

1. Agents work only in `app/`. Everything else is written by hand.
2. For the platform, official docs come first. AI may explain syntax but not provide solutions.
3. Agent code goes through the same tests and pipeline as any other code.
4. After the GitOps setup, nothing is deployed with a manual `kubectl apply`.
5. Each finished topic gets a note in `notes/`, including what broke and how I fixed it.
