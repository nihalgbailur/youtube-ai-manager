# Git Commands Explained

A quick reference guide for common Git commands and concepts.

---

## 🚀 Pushing to GitHub (First Time)

```bash
git init                                    # Initialize git repo
git add .                                   # Stage all files
git commit -m "Initial commit"              # Create first commit
git remote add origin <repo-url>            # Connect to GitHub
git branch -M main                          # Rename branch to 'main'
git push -u origin main                     # Push to GitHub
```

---

## ❓ FAQ: Why is `git branch -M main` needed?

### The Question
> After `git remote add`, can't we just do `git push`? Why is `git branch -M main` needed?

### The Answer

When you run `git init`, Git creates a default branch. But the **default name depends on your Git version**:

| Git Version | Default Branch Name |
|-------------|---------------------|
| Older (< 2.28) | `master` |
| Newer (≥ 2.28) | `main` |

GitHub now uses `main` as the standard default branch. If your local branch is named `master` but GitHub expects `main`, you'll run into issues.

### What Each Command Does

| Command | Purpose |
|---------|---------|
| `git branch -M main` | **Renames** current branch to `main` |
| `-M` flag | Force rename (overwrites if `main` exists) |
| `-m` flag | Soft rename (fails if `main` exists) |

### Can You Skip It?

**Yes**, if your branch is already named `main`:
```bash
git branch    # Check your current branch name
```

If it shows `* main`, you can skip the rename step.

### TL;DR

`git branch -M main` is a **safety step** to ensure your local branch name matches what GitHub expects. It's optional if your branch is already called `main`.

---

## 📚 Other Useful Commands

```bash
# Check status
git status

# View commit history
git log --oneline

# Create new branch
git checkout -b feature-name

# Switch branches
git checkout main

# Pull latest changes
git pull origin main

# Push changes
git push origin main
```

---

## 🔗 Resources

- [Git Documentation](https://git-scm.com/doc)
- [GitHub Guides](https://guides.github.com/)
- [Git Cheat Sheet](https://education.github.com/git-cheat-sheet-education.pdf)
