#!/bin/bash

set -e  # Exit on any error

# ANSI color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # White Color

print_status() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

print_error() {
    print_status "$RED" "❌ ERROR: $1"
}

print_success() {
    print_status "$GREEN" "✅ $1"
}

print_info() {
    print_status "$NC" "ℹ️  $1"
}

print_warning() {
  print_status "$YELLOW" "WARNING: $1"
}

command_exists() {
    command -v "$1" >/dev/null 2>&1
}

check_git_status() {
    if ! git rev-parse --git-dir > /dev/null 2>&1; then
        print_error "Not in a git repository"
        return 1
    fi
    
    local unstaged_files=$(git diff --name-only)
    local staged_files=$(git diff --cached --name-only)

    local all_uncommitted=$(printf "%s\n%s" "$unstaged_files" "$staged_files" | sort -u | grep -v '^$')

    if [ -n "$all_uncommitted" ]; then
        print_error "Uncommitted files detected (other than changeset files):"
        echo
        echo "$all_uncommitted" | while IFS= read -r file; do
            if [ -n "$file" ]; then
                # Check if file is staged or unstaged
                if echo "$staged_files" | grep -q "^${file}$"; then
                    if echo "$unstaged_files" | grep -q "^${file}$"; then
                        print_status "$YELLOW" "  📝 $file (staged + unstaged changes)"
                    else
                        print_status "$YELLOW" "  📋 $file (staged)"
                    fi
                else
                    print_status "$RED" "  ❓ $file (unstaged)"
                fi
            fi
        done
        echo
        print_info "Please commit or stash these files before running the release process."
        print_info "Only changeset files should be uncommitted during release."
        return 1
    fi

    return 0
}

check_changeset() {
    if ! command_exists "changeset"; then
        print_error "changeset command not found. Install with: npm install -g @changesets/cli"
        return 1
    fi
    
    # Check if .changeset directory exists
    if [ ! -d ".changeset" ]; then
        print_error ".changeset directory not found. Initialize with: changeset init"
        return 1
    fi
    
    # Check if there are any changeset files to version
    local changeset_files=$(find .changeset -name "*.md" -not -name "README.md" -not -name "config.json" 2>/dev/null)
    if [ -z "$changeset_files" ]; then
        print_error "No changeset files found. Create one with: changeset"
        return 1
    fi
    
    return 0
}

run_command() {
    local description=$1
    local command=$2
    
    print_info "Running: $description"
    print_info "Command: $command"
    
    if eval "$command"; then
        print_success "$description completed"
        return 0
    else
        print_error "$description failed"
        return 1
    fi
}

# Function to prompt user for confirmation
confirm_execution() {
    echo
    print_info "Ready to release..."
    echo
    
    read -p "Do you want to proceed? (y/n): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        return 0
    else
        print_info "Operation cancelled by user"
        return 1
    fi
}

main() {
    print_info "🔍 Pre-flight checks starting..."
    echo
    
    # Perform all checks first
    local checks_passed=true
    
    print_info "Checking git repository..."
    if check_git_status; then
        print_success "Git repository check passed"
    else
        checks_passed=false
    fi
    
    print_info "Checking changeset availability..."
    if check_changeset; then
        print_success "Changeset check passed"
    else
        checks_passed=false
    fi
    
    echo
    
    if [ "$checks_passed" = false ]; then
        print_error "Pre-flight checks failed. Please fix the issues above before proceeding."
        exit 1
    fi
    
    print_success "All pre-flight checks passed!"
    
    if ! confirm_execution; then
        exit 0
    fi
    
    echo
    print_info "🚀 Starting release process..."
    echo
    
    run_command "Changeset version" "pnpm changeset version" || exit 1
    echo
    
    run_command "pnpm install" "pnpm install" || exit 1
    echo
    
    run_command "Git add all changes" "git add ." || exit 1
    echo
    
    run_command "Git commit" "git commit -m \"chore(release): publish\"" || exit 1
    echo
    
    run_command "Changeset tag" "pnpm changeset tag" || exit 1
    echo
    
    print_success "🎉 Release process completed successfully!"
    print_info "Don't forget to push your changes: git push origin --follow-tags"
}

main "$@"
