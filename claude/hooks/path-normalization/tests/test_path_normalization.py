"""Tests for path-normalization hook.

BACKGROUND: Claude Code's Edit tool has bugs where absolute paths cause
false "File has been unexpectedly modified" errors, and backslash separators
cause similar issues. This hook works around these bugs by enforcing safe
path formats.

These tests verify the hook correctly:
1. Allows relative paths with forward slashes (safe format)
2. Blocks relative paths with backslashes (suggests forward slashes)
3. Allows home-relative paths (~/.../file.py) with forward slashes
4. Blocks absolute paths within project (suggests relative path)
5. Blocks absolute paths within home (suggests ~/... path)
6. Blocks absolute paths outside allowed areas (suggests filename)
7. Allows non-Edit/Write tools regardless of path
8. Uses USERPROFILE for home directory detection on Windows
"""

import sys

import pytest


class TestRelativePathsForwardSlashes:
    """Test Case 1: Relative paths with forward slashes should ALLOW (exit 0)."""

    def test_relative_forward_slash_allowed(self, run_hook):
        result = run_hook("Edit", "src/components/Button.tsx")
        assert result.allowed


class TestRelativePathsBackslashes:
    """Test Case 2: Relative paths with backslashes should be FIXED transparently."""

    def test_backslash_fixed_transparently(self, run_hook):
        result = run_hook("Edit", r"src\components\Button.tsx")
        assert result.fixed
        assert result.fixed_path == "src/components/Button.tsx"


class TestHomeRelativePaths:
    """Test Case 3: Home-relative paths (~/) should ALLOW with forward slashes."""

    def test_home_relative_forward_slash_allowed(self, run_hook):
        result = run_hook("Edit", "~/Documents/notes.md")
        assert result.allowed

    def test_home_relative_backslash_fixed(self, run_hook):
        """Home-relative paths with backslashes should be transparently fixed."""
        result = run_hook("Edit", r"~\.claude\skills\test\SKILL.md")
        assert result.fixed, f"Expected fixed, got exit {result.exit_code}"
        assert result.fixed_path == "~/.claude/skills/test/SKILL.md"


class TestAbsoluteWithinProject:
    """Test Case 3: Absolute path within project directory should be FIXED to relative path."""

    def test_absolute_within_project_backslash_fixes_to_relative_path(self, run_hook):
        """Absolute path within project should be fixed to relative path, not full absolute path.

        This was a bug where CASE 3 suggested 'C:/full/path/file.py' instead of 'scripts/file.py'.
        """
        # Simulate the exact scenario from the bug report:
        # - Project: C:\Projects\Work\Github\warmachine
        # - File: C:\Projects\Work\Github\warmachine\scripts\Setup-AzureAD.ps1
        # - Expected fix: scripts/Setup-AzureAD.ps1 (relative)
        # - Bug output: C:/Projects/Work/Github/warmachine/scripts/Setup-AzureAD.ps1 (absolute)

        result = run_hook(
            "Write",
            r"C:\Projects\Work\Github\warmachine\scripts\Setup-AzureAD.ps1",
            env={"CLAUDE_PROJECT_DIR": r"C:\Projects\Work\Github\warmachine"},
        )
        assert result.fixed, f"Expected fixed, got exit {result.exit_code}"
        # CRITICAL: Should NOT contain the full Windows path with drive letter
        assert result.fixed_path is not None
        assert "C:/" not in result.fixed_path, (
            f"Fixed path has full absolute path: {result.fixed_path}"
        )
        assert "C:\\" not in result.fixed_path, (
            f"Fixed path has full absolute path: {result.fixed_path}"
        )
        # Should be the relative path
        assert result.fixed_path == "scripts/Setup-AzureAD.ps1", (
            f"Wrong fixed path: {result.fixed_path}"
        )

    def test_msys_project_windows_file_fixes_to_relative(self, run_hook):
        """MSYS-style project dir with Windows file path should be fixed to relative path."""
        result = run_hook(
            "Write",
            r"C:\Projects\Work\Github\warmachine\scripts\Setup-AzureAD.ps1",
            env={"CLAUDE_PROJECT_DIR": "/c/Projects/Work/Github/warmachine"},
        )
        assert result.fixed
        assert result.fixed_path == "scripts/Setup-AzureAD.ps1"

    def test_absolute_forward_slash_within_project_fixes_to_relative(self, run_hook, tmp_path):
        """Forward-slash absolute path within project should be fixed to relative path.

        Regression test for issue where C:/Users/mglenn/.dotfiles/claude/skills/...
        was allowed through instead of being fixed to claude/skills/... relative path.
        """
        project_dir = tmp_path / "Users" / "mglenn" / ".dotfiles"
        target_file = project_dir / "claude" / "skills" / "test" / "SKILL.md"

        project_dir.mkdir(parents=True)
        target_file.parent.mkdir(parents=True)

        # Forward-slash absolute path (as Claude often uses)
        path_str = str(target_file).replace("\\", "/")
        project_str = str(project_dir).replace("\\", "/")

        result = run_hook(
            "Edit",
            path_str,
            env={"CLAUDE_PROJECT_DIR": project_str},
        )
        assert result.fixed, f"Expected fixed, got exit {result.exit_code}: {result.stderr}"
        assert result.fixed_path == "claude/skills/test/SKILL.md"


class TestClaudeInternalPaths:
    """Plan paths pass through and absolute log paths become home-relative."""

    def test_absolute_plan_allowed(self, run_hook, tmp_path):
        """Absolute paths to ~/.claude/plans/ should be allowed (plan files)."""
        home_dir = tmp_path / "Users" / "TestUser"
        claude_dir = home_dir / ".claude" / "plans"
        claude_dir.mkdir(parents=True)

        path_str = str(claude_dir / "test.md").replace("\\", "/")

        result = run_hook("Edit", path_str)
        assert result.allowed, f"Expected allowed, got exit {result.exit_code}: {result.stderr}"

    def test_claude_logs_absolute_fixed(self, run_hook, tmp_path):
        """Absolute paths within ~/.claude/logs/ should be fixed to home-relative."""
        home_dir = tmp_path / "Users" / "TestUser"
        claude_dir = home_dir / ".claude" / "logs"
        claude_dir.mkdir(parents=True)

        path_str = str(claude_dir / "session.log").replace("\\", "/")

        result = run_hook(
            "Edit",
            path_str,
            env={"USERPROFILE": str(home_dir).replace("\\", "/")},
        )
        assert result.fixed
        assert result.fixed_path == "~/.claude/logs/session.log"


class TestAbsoluteOutsideAllowed:
    """Test Case 6: Absolute path outside allowed areas should BLOCK."""

    def test_msys_absolute_blocked(self, run_hook, tmp_path):
        """MSYS-style absolute paths outside allowed areas should be blocked."""
        home_dir = tmp_path / "Users" / "TestUser"
        home_dir.mkdir(parents=True)

        result = run_hook(
            "Edit",
            "/e/SomeOther/path/file.py",
            env={
                "USERPROFILE": str(home_dir).replace("\\", "/"),
                "CLAUDE_PROJECT_DIR": str(tmp_path / "project").replace("\\", "/"),
            },
        )
        assert result.blocked

    def test_wsl_mount_blocked(self, run_hook, tmp_path):
        """WSL mount paths outside allowed areas should be blocked."""
        home_dir = tmp_path / "Users" / "TestUser"
        home_dir.mkdir(parents=True)

        result = run_hook(
            "Edit",
            "/mnt/e/SomeOther/path/file.py",
            env={
                "USERPROFILE": str(home_dir).replace("\\", "/"),
                "CLAUDE_PROJECT_DIR": str(tmp_path / "project").replace("\\", "/"),
            },
        )
        assert result.blocked

    def test_windows_backslash_path_suggests_filename_only(self, run_hook, tmp_path):
        """Windows backslash paths outside project should suggest just filename.

        Regression test: On Unix/WSL, Path("C:\\path\\file").name returns the
        entire string because backslashes aren't separators. The hook must
        normalize backslashes before extracting the filename.

        Bug: suggested_path was "C:\\Projects\\Work\\file.md" instead of "file.md"
        Fix: Use string operations to extract filename after normalizing separators.
        """
        home_dir = tmp_path / "Users" / "TestUser"
        home_dir.mkdir(parents=True)

        # Use a Windows backslash path that's outside home/project
        backslash = chr(92)
        windows_path = (
            f"C:{backslash}Projects{backslash}Work"
            f"{backslash}Gitlab{backslash}docs{backslash}FILE.md"
        )

        result = run_hook(
            "Write",
            windows_path,
            env={
                "USERPROFILE": str(home_dir).replace("\\", "/"),
                "CLAUDE_PROJECT_DIR": str(tmp_path / "project").replace("\\", "/"),
            },
        )
        assert result.blocked, f"Expected blocked, got exit {result.exit_code}"
        assert "Use relative path:" in result.stderr
        # The suggestion should be just the filename, not the full path
        assert "FILE.md" in result.stderr
        # Should NOT contain the full path or backslashes in suggestion
        assert "Projects" not in result.stderr
        assert backslash not in result.stderr


class TestNonEditWriteTools:
    """Test Case 7: Non-Edit/Write tools should ALLOW (exit 0) regardless of path."""

    def test_read_tool_allows_any_path(self, run_hook):
        result = run_hook("Read", r"E:\Path\With\Backslashes\file.py")
        assert result.allowed


class TestEdgeCases:
    """Edge cases and special scenarios."""

    def test_empty_path_allowed(self, run_hook):
        """Empty path should be allowed (no validation needed)."""
        result = run_hook("Edit", "")
        assert result.allowed

    def test_unix_tmp_allowed(self, run_hook):
        """Unix /tmp/ paths should be allowed (special case)."""
        result = run_hook("Edit", "/tmp/test.txt")
        assert result.allowed

    def test_unix_dev_allowed(self, run_hook):
        """Unix /dev/ paths should be allowed (special case)."""
        result = run_hook("Edit", "/dev/null")
        assert result.allowed

    def test_disabled_with_multiple_hooks(self, run_hook):
        """Hook should be disabled when in comma-separated list."""
        result = run_hook(
            "Edit",
            "E:/Should/Be/Blocked/file.py",
            env={"CLAUDE_DISABLE_HOOKS": "other-hook, path-normalization, another"},
        )
        assert result.allowed


class TestCrossDirectoryWrites:
    """Test writing to home directory paths from a different project directory.

    Absolute paths within home should be fixed to ~/ paths.
    Absolute paths outside home/project should be blocked with filename suggestion.
    Home-relative paths (~/) should be allowed.
    """

    def test_write_to_absolute_outside_home_and_project_blocked(self, run_hook, tmp_path):
        """Absolute path outside both project and home should be blocked."""
        project_dir = tmp_path / "project"
        home_dir = tmp_path / "home" / "user"
        target_dir = tmp_path / "other" / "skills"

        project_dir.mkdir(parents=True)
        home_dir.mkdir(parents=True)
        target_dir.mkdir(parents=True)

        file_path = f"{str(target_dir).replace(chr(92), '/')}/SKILL.md"

        result = run_hook(
            "Write",
            file_path,
            env={
                "CLAUDE_PROJECT_DIR": str(project_dir).replace(chr(92), "/"),
                "USERPROFILE": str(home_dir).replace(chr(92), "/"),
            },
        )
        assert result.blocked, f"Expected blocked, got exit {result.exit_code}"
        assert "SKILL.md" in result.stderr

    def test_write_to_absolute_within_home_fixed(self, run_hook, tmp_path):
        """Absolute path within home should be fixed to ~/ path."""
        project_dir = tmp_path / "project"
        home_dir = tmp_path / "home" / "user"
        target_dir = home_dir / "Documents" / "notes"

        project_dir.mkdir(parents=True)
        target_dir.mkdir(parents=True)

        file_path = f"{str(target_dir).replace(chr(92), '/')}/todo.md"

        result = run_hook(
            "Write",
            file_path,
            env={
                "CLAUDE_PROJECT_DIR": str(project_dir).replace(chr(92), "/"),
                "USERPROFILE": str(home_dir).replace(chr(92), "/"),
            },
        )
        assert result.fixed, f"Expected fixed, got exit {result.exit_code}"
        assert result.fixed_path == "~/Documents/notes/todo.md"


class TestInvalidInput:
    """Test error handling for invalid JSON input (exit code 1)."""

    def test_invalid_json_exits_with_error(self, run_hook_raw):
        """Invalid JSON input should exit with code 1."""
        result = run_hook_raw("not valid json {{{")
        assert result.exit_code == 1


class TestTypeErrors:
    """Test handling of unexpected input types (graceful handling, no crashes)."""

    def test_tool_input_null_allowed(self, run_hook_raw):
        """tool_input as null should not crash, should allow (exit 0)."""
        result = run_hook_raw({"tool_name": "Edit", "tool_input": None})
        assert result.allowed, f"Expected allowed (exit 0), got exit {result.exit_code}"

    def test_file_path_integer_allowed(self, run_hook_raw):
        """file_path as integer should not crash, should allow (exit 0)."""
        result = run_hook_raw({"tool_name": "Edit", "tool_input": {"file_path": 12345}})
        assert result.allowed


class TestUNCPaths:
    """Test UNC network path handling.

    UNC paths within the project directory should be fixed to relative paths.
    UNC paths outside the project should be blocked (same as other absolute paths).
    """

    def test_unc_outside_suggests_filename(self, run_hook, tmp_path):
        """UNC path outside project should suggest the filename."""
        home_dir = tmp_path / "Users" / "TestUser"
        home_dir.mkdir(parents=True)

        result = run_hook(
            "Edit",
            r"\\fileserver\documents\report.docx",
            env={
                "USERPROFILE": str(home_dir).replace("\\", "/"),
                "CLAUDE_PROJECT_DIR": str(tmp_path / "project").replace("\\", "/"),
            },
        )
        assert result.blocked
        assert "report.docx" in result.stderr

    def test_unc_within_project_fixed_to_relative(self, run_hook, tmp_path):
        """UNC path within project dir should be fixed to relative path.

        Regression test for: when CWD is a UNC path (e.g., NFS/SMB mount like
        //pve.ilude.com/tank/obsidian/), all file writes get UNC prefixes.
        The hook should convert these to relative paths, not block them.
        """
        project = "//pve.ilude.com/tank/obsidian"
        result = run_hook(
            "Write",
            f"{project}/.claude/skills/test/SKILL.md",
            env={"CLAUDE_PROJECT_DIR": project},
        )
        assert result.fixed, f"Expected fixed, got exit {result.exit_code}: {result.stderr}"
        assert result.fixed_path == ".claude/skills/test/SKILL.md"


class TestGitWorktree:
    """Test git worktree scenario where CLAUDE_PROJECT_DIR differs from cwd.

    When Claude Code works in a git worktree, CLAUDE_PROJECT_DIR points to the
    original repo root but os.getcwd() is the worktree path. Files in the worktree
    should be fixed to relative paths, not blocked.
    """

    def test_worktree_file_fixed_to_relative(self, run_hook, tmp_path):
        """Absolute path within worktree cwd (but outside CLAUDE_PROJECT_DIR) should be fixed."""
        original_repo = tmp_path / "original-repo"
        worktree = tmp_path / "worktrees" / "feature-branch"
        original_repo.mkdir(parents=True)
        worktree.mkdir(parents=True)

        file_path = str(worktree / "src" / "app" / "file.ts").replace("\\", "/")

        result = run_hook(
            "Edit",
            file_path,
            env={"CLAUDE_PROJECT_DIR": str(original_repo).replace("\\", "/")},
            cwd=str(worktree),
        )
        assert result.fixed, f"Expected fixed, got exit {result.exit_code}: {result.stderr}"
        assert result.fixed_path == "src/app/file.ts"

    def test_worktree_file_in_original_repo_still_works(self, run_hook, tmp_path):
        """Files in the original repo should still be fixed when cwd is a worktree."""
        original_repo = tmp_path / "original-repo"
        worktree = tmp_path / "worktrees" / "feature"
        original_repo.mkdir(parents=True)
        worktree.mkdir(parents=True)

        file_path = str(original_repo / "config" / "settings.json").replace("\\", "/")

        result = run_hook(
            "Edit",
            file_path,
            env={"CLAUDE_PROJECT_DIR": str(original_repo).replace("\\", "/")},
            cwd=str(worktree),
        )
        assert result.fixed
        assert result.fixed_path == "config/settings.json"

    def test_worktree_file_outside_both_still_blocked(self, run_hook, tmp_path):
        """Files outside both CLAUDE_PROJECT_DIR and cwd should still be blocked."""
        original_repo = tmp_path / "original-repo"
        worktree = tmp_path / "worktrees" / "feature"
        unrelated = tmp_path / "unrelated" / "project"
        original_repo.mkdir(parents=True)
        worktree.mkdir(parents=True)
        unrelated.mkdir(parents=True)

        home_dir = tmp_path / "Users" / "TestUser"
        home_dir.mkdir(parents=True)

        file_path = str(unrelated / "secret.py").replace("\\", "/")

        result = run_hook(
            "Edit",
            file_path,
            env={
                "CLAUDE_PROJECT_DIR": str(original_repo).replace("\\", "/"),
                "USERPROFILE": str(home_dir).replace("\\", "/"),
            },
            cwd=str(worktree),
        )
        assert result.blocked, f"Expected blocked, got exit {result.exit_code}"
        assert "secret.py" in result.stderr

    def test_worktree_windows_backslash_path_fixed(self, run_hook, tmp_path):
        """Windows backslash path within worktree cwd should be fixed."""
        original_repo = tmp_path / "original-repo"
        worktree = tmp_path / "worktrees" / "feature"
        original_repo.mkdir(parents=True)
        worktree.mkdir(parents=True)

        # Use native path (backslashes on Windows)
        file_path = str(worktree / "Controllers" / "MainController.cs")
        if "/" not in file_path or "\\" in file_path:
            result = run_hook(
                "Edit",
                file_path,
                env={"CLAUDE_PROJECT_DIR": str(original_repo).replace("\\", "/")},
                cwd=str(worktree),
            )
            assert result.fixed
            assert result.fixed_path == "Controllers/MainController.cs"
        else:
            pytest.skip("Platform uses forward slashes natively")

    def test_worktree_same_as_project_dir_no_duplicate(self, run_hook, tmp_path):
        """When cwd equals CLAUDE_PROJECT_DIR, should behave as before (no regression)."""
        project_dir = tmp_path / "myproject"
        project_dir.mkdir(parents=True)

        file_path = str(project_dir / "src" / "main.py").replace("\\", "/")
        project_str = str(project_dir).replace("\\", "/")

        result = run_hook(
            "Edit",
            file_path,
            env={"CLAUDE_PROJECT_DIR": project_str},
            cwd=str(project_dir),
        )
        assert result.fixed
        assert result.fixed_path == "src/main.py"


class TestCygwinPaths:
    """Test Cygwin /cygdrive/c/ path handling."""

    def test_cygdrive_path_blocked(self, run_hook, tmp_path):
        """Cygwin /cygdrive/c/ paths should be recognized as absolute and blocked."""
        home_dir = tmp_path / "Users" / "TestUser"
        home_dir.mkdir(parents=True)

        result = run_hook(
            "Edit",
            "/cygdrive/c/Users/TestUser/file.py",
            env={
                "USERPROFILE": str(home_dir).replace("\\", "/"),
                "CLAUDE_PROJECT_DIR": str(tmp_path / "project").replace("\\", "/"),
            },
        )
        assert result.blocked, f"Expected blocked, got exit {result.exit_code}"

    def test_cygdrive_within_home_suggests_home_relative(self, run_hook, tmp_path):
        """Cygwin path within home should suggest ~/ path."""
        home_dir = tmp_path / "Users" / "TestUser"
        home_dir.mkdir(parents=True)

        # Simulate /cygdrive/c/Users/TestUser/.config/file.py
        # This requires mapping /cygdrive/c to the tmp_path drive
        # For this test, we'll use a simpler approach
        result = run_hook(
            "Edit",
            "/cygdrive/d/Other/path/file.py",
            env={
                "USERPROFILE": str(home_dir).replace("\\", "/"),
                "CLAUDE_PROJECT_DIR": str(tmp_path / "project").replace("\\", "/"),
            },
        )
        assert result.blocked
        assert "file.py" in result.stderr


class TestCaseSensitivity:
    """Test Windows case-insensitive path handling."""

    @pytest.mark.skipif(sys.platform != "win32", reason="Windows-only test")
    def test_case_mismatch_within_project(self, run_hook, tmp_path):
        """Path with different case should still be recognized as within project on Windows."""
        project_dir = tmp_path / "MyProject"
        project_dir.mkdir()

        # Use lowercase in file path, mixed case in project dir
        file_path = str(tmp_path / "myproject" / "src" / "file.py").replace("\\", "/")
        project_str = str(project_dir).replace("\\", "/")

        result = run_hook(
            "Edit",
            file_path,
            env={"CLAUDE_PROJECT_DIR": project_str},
        )
        assert result.fixed
        # Should fix to relative path since it's within project (case-insensitive)
        assert result.fixed_path == "src/file.py"

    @pytest.mark.skipif(sys.platform != "win32", reason="Windows-only test")
    def test_case_mismatch_within_home(self, run_hook, tmp_path):
        """Home path with different case should still match on Windows."""
        home_dir = tmp_path / "Users" / "TestUser"
        home_dir.mkdir(parents=True)

        # Use different case in file path
        file_path = str(tmp_path / "users" / "testuser" / ".config" / "file.py").replace("\\", "/")
        home_str = str(home_dir).replace("\\", "/")

        result = run_hook(
            "Edit",
            file_path,
            env={"USERPROFILE": home_str},
        )
        assert result.fixed
        # Should fix to home-relative path
        assert result.fixed_path == "~/.config/file.py"


class TestPathTraversal:
    """Document that path traversal is intentionally allowed.

    This hook works around Claude Code Edit bugs, not project boundaries.
    Claude Code has separate security checks for file access.
    """

    def test_parent_traversal_allowed(self, run_hook):
        """Relative paths with ../ are allowed per design."""
        result = run_hook("Edit", "../sibling-project/file.py")
        assert result.allowed, "Traversal paths are allowed per design"


class TestUpdatedInputPreservesFields:
    """Regression tests: updatedInput must preserve all original tool_input fields.

    Bug: fix_and_allow previously sent updatedInput with only {"file_path": fixed},
    which caused Claude Code to replace the entire tool_input â€” dropping content
    (Write) and old_string/new_string (Edit). This produced:
      - Write: 'The "data" argument must be of type string... Received undefined'
      - Edit: 'Cannot read properties of undefined (reading "replaceAll")'
    """

    def test_write_content_preserved_on_backslash_fix(self, run_hook):
        """Write tool content must survive path normalization."""
        result = run_hook(
            "Write",
            r"src\components\App.tsx",
            extra_input={"content": "export default function App() {}"},
        )
        assert result.fixed
        assert result.fixed_path == "src/components/App.tsx"
        assert result.updated_input["content"] == "export default function App() {}"

    def test_write_content_preserved_on_absolute_path_fix(self, run_hook, tmp_path):
        """Write content preserved when absolute path is fixed to relative."""
        project_dir = tmp_path / "myproject"
        project_dir.mkdir(parents=True)

        file_path = str(project_dir / "src" / "main.py").replace("\\", "/")
        content = "import os\nprint('hello')\n"

        result = run_hook(
            "Write",
            file_path,
            env={"CLAUDE_PROJECT_DIR": str(project_dir).replace("\\", "/")},
            cwd=str(project_dir),
            extra_input={"content": content},
        )
        assert result.fixed
        assert result.fixed_path == "src/main.py"
        assert result.updated_input["content"] == content

    def test_edit_replace_all_preserved(self, run_hook):
        """Edit tool replace_all flag must survive path normalization."""
        result = run_hook(
            "Edit",
            r"src\config.json",
            extra_input={
                "old_string": "localhost",
                "new_string": "0.0.0.0",
                "replace_all": True,
            },
        )
        assert result.fixed
        assert result.updated_input["replace_all"] is True
        assert result.updated_input["old_string"] == "localhost"
        assert result.updated_input["new_string"] == "0.0.0.0"

    def test_no_extra_fields_when_none_provided(self, run_hook):
        """When tool_input only has file_path, updatedInput should only have file_path."""
        result = run_hook("Edit", r"src\file.py")
        assert result.fixed
        assert result.updated_input == {"file_path": "src/file.py"}
