/**
 * Resolves an @username to a forum profile BBCode link when the account exists.
 *
 * @param {string} value
 * @returns {Promise<string>} The profile link or the original value.
 */
const resolveProfile = async (value) => {
  if (!value.startsWith("@")) {
    return value;
  }

  const name = value.slice(1).trim();
  if (!name) {
    return value;
  }

  const userId = Number(window.UserID);
  const groupId = Number(window.GroupID);
  const login = window.UserLogin;
  if (
    Number.isSafeInteger(userId) &&
    userId > 0 &&
    groupId > 0 &&
    groupId !== 3 &&
    typeof login === "string" &&
    login.toLowerCase() === name.toLowerCase()
  ) {
    return `[url=${window.location.origin}/profile.php?id=${userId}]${login}[/url]`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const params = new URLSearchParams({
      method: "users.get",
      username: name,
      fields: "user_id,username",
      charset: "utf-8",
      format: "json"
    });
    const response = await fetch(`/api.php?${params}`, {
      signal: controller.signal
    });
    if (!response.ok) {
      return value;
    }

    const data = await response.json();
    const user = data.response?.users?.[0];
    const id = Number(user?.user_id);
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      typeof user.username !== "string" ||
      user.username.toLowerCase() !== name.toLowerCase()
    ) {
      return value;
    }

    return `[url=${window.location.origin}/profile.php?id=${id}]${user.username}[/url]`;
  } catch {
    return value;
  } finally {
    clearTimeout(timeout);
  }
};

export default resolveProfile;
