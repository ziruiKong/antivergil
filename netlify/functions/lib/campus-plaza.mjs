function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

const adminSubjects = new Set([
  "official:antivergil",
  ...String(process.env.ANTIVERGIL_PLAZA_ADMINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
]);

function cleanTags(value, legacyTopic = "") {
  const source = Array.isArray(value) ? value : [legacyTopic];
  const unique = new Set();
  const tags = [];
  for (const item of source) {
    const tag = cleanText(item, 40).replace(/^#+/, "").trim();
    const key = tag.toLowerCase();
    if (!tag || unique.has(key)) continue;
    unique.add(key);
    tags.push(tag);
    if (tags.length === 5) break;
  }
  return tags;
}

function cleanCourse(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const code = cleanText(value.code, 24);
  if (!code) return null;
  return {
    code,
    title: cleanText(value.title, 180),
    instructor: cleanText(value.instructor, 120),
    classId: cleanText(value.classId, 80),
  };
}

function cleanCourses(value, legacyCourse = null) {
  const source = Array.isArray(value) ? [...value, legacyCourse] : [legacyCourse];
  const unique = new Set();
  const courses = [];
  for (const item of source) {
    const course = cleanCourse(item);
    if (!course) continue;
    const key = course.code.toUpperCase();
    if (unique.has(key)) continue;
    unique.add(key);
    courses.push(course);
    if (courses.length === 2) break;
  }
  return courses;
}

async function notifyPlazaPost(sql, actor, postId) {
  try {
    await sql`INSERT INTO campus_plaza_notifications (recipient, actor, kind, post_id)
      SELECT recipient.subject, ${actor}, 'post', ${postId}
      FROM campus_people recipient
      WHERE recipient.subject <> ${actor}
        AND recipient.subject <> 'official:antivergil'
      ON CONFLICT DO NOTHING`;
  } catch (error) {
    console.error("Plaza post notifications could not be created", error?.message || "unknown");
  }
}

async function notifyPlazaReply(sql, actor, postId, commentId) {
  try {
    await sql`INSERT INTO campus_plaza_notifications (recipient, actor, kind, post_id, comment_id)
      SELECT DISTINCT recipient.subject, ${actor}, 'reply', ${postId}, ${commentId}
      FROM (
        SELECT post.author AS subject
        FROM campus_plaza_posts post
        WHERE post.id = ${postId}
        UNION
        SELECT reply.author AS subject
        FROM campus_plaza_comments reply
        WHERE reply.post_id = ${postId}
      ) recipient
      WHERE recipient.subject <> ${actor}
        AND recipient.subject <> 'official:antivergil'
      ON CONFLICT DO NOTHING`;
  } catch (error) {
    console.error("Plaza reply notifications could not be created", error?.message || "unknown");
  }
}

async function notifyPlazaVote(sql, actor, postId, value) {
  try {
    await sql`INSERT INTO campus_plaza_notifications (recipient, actor, kind, post_id, vote)
      SELECT post.author, ${actor}, 'vote', post.id, ${value}
      FROM campus_plaza_posts post
      WHERE post.id = ${postId}
        AND post.author <> ${actor}
      ON CONFLICT DO NOTHING`;
  } catch (error) {
    console.error("Plaza vote notification could not be created", error?.message || "unknown");
  }
}

export async function campusPlaza(request, send, sql, subject) {
  const isAdmin = adminSubjects.has(subject);
  if (request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const query = cleanText(params.get("q"), 160);
    const courseQuery = cleanText(params.get("course"), 80);
    if (query || courseQuery) {
      const pattern = `%${query}%`;
      const coursePattern = `%${courseQuery || query}%`;
      const posts = await sql`SELECT post.id::text AS id, post.topic, post.tags, post.title, post.body,
          post.course,
          CASE
            WHEN post.courses IS NOT NULL
              AND jsonb_typeof(post.courses) = 'array'
              AND jsonb_array_length(post.courses) > 0 THEN post.courses
            WHEN post.course IS NULL THEN '[]'::jsonb
            WHEN jsonb_typeof(post.course) = 'array' THEN post.course
            ELSE jsonb_build_array(post.course)
          END AS courses,
          post.created_at AS "createdAt", post.updated_at AS "updatedAt",
          author.invite_code AS code, author.display_name AS name, author.points,
          profile.profile->>'avatarUrl' AS "avatarUrl",
          profile.profile->>'major' AS major,
          profile.profile->>'institution' AS institution,
          COALESCE(votes.score, 0)::int AS score,
          COALESCE(votes.mine, 0)::int AS "myVote",
          (post.author = ${subject} OR ${isAdmin}) AS "canDelete",
          (post.author = ${subject} OR ${isAdmin}) AS "canEdit",
          (SELECT count(*)::int FROM campus_plaza_comments comment
            WHERE comment.post_id = post.id) AS "commentCount"
        FROM campus_plaza_posts post
        JOIN campus_people author ON author.subject = post.author
        LEFT JOIN campus_profiles profile ON profile.subject = post.author
        LEFT JOIN LATERAL (
          SELECT SUM(vote.value)::int AS score,
            MAX(vote.value) FILTER (WHERE vote.subject = ${subject})::int AS mine
          FROM campus_plaza_votes vote
          WHERE vote.post_id = post.id
        ) votes ON true
        WHERE (
          ${query} = ''
          OR post.title ILIKE ${pattern}
          OR post.body ILIKE ${pattern}
          OR post.topic ILIKE ${pattern}
          OR array_to_string(COALESCE(post.tags, ARRAY[]::text[]), ' ') ILIKE ${pattern}
          OR post.course::text ILIKE ${pattern}
          OR COALESCE(post.courses, '[]'::jsonb)::text ILIKE ${pattern}
          OR EXISTS (
            SELECT 1 FROM campus_plaza_comments reply
            WHERE reply.post_id = post.id AND reply.body ILIKE ${pattern}
          )
        )
        AND (
          ${courseQuery} = ''
          OR post.course::text ILIKE ${coursePattern}
          OR COALESCE(post.courses, '[]'::jsonb)::text ILIKE ${coursePattern}
          OR post.title ILIKE ${coursePattern}
          OR post.body ILIKE ${coursePattern}
        )
        ORDER BY post.created_at DESC, post.id DESC
        LIMIT 40`;
      const postIdsJson = JSON.stringify(posts.map((post) => post.id));
      const comments = posts.length
        ? await sql`SELECT comment.id::text AS id, comment.post_id::text AS "postId",
            comment.body, comment.created_at AS "createdAt",
            author.invite_code AS code, author.display_name AS name, author.points,
            profile.profile->>'avatarUrl' AS "avatarUrl",
            profile.profile->>'major' AS major,
            profile.profile->>'institution' AS institution,
            (comment.author = ${subject} OR ${isAdmin}) AS "canDelete"
          FROM campus_plaza_comments comment
          JOIN campus_people author ON author.subject = comment.author
          LEFT JOIN campus_profiles profile ON profile.subject = comment.author
          WHERE comment.post_id IN (
            SELECT value::bigint FROM jsonb_array_elements_text(${postIdsJson}::jsonb)
          )
          ORDER BY comment.created_at, comment.id
          LIMIT 500`
        : [];
      return send({ posts, comments, topics: [], activity: [], query, course: courseQuery });
    }
    const posts = await sql`SELECT post.id::text AS id, post.topic, post.tags, post.title, post.body,
        post.course,
        CASE
          WHEN post.courses IS NOT NULL
            AND jsonb_typeof(post.courses) = 'array'
            AND jsonb_array_length(post.courses) > 0 THEN post.courses
          WHEN post.course IS NULL THEN '[]'::jsonb
          WHEN jsonb_typeof(post.course) = 'array' THEN post.course
          ELSE jsonb_build_array(post.course)
        END AS courses,
        post.created_at AS "createdAt", post.updated_at AS "updatedAt",
        author.invite_code AS code, author.display_name AS name, author.points,
        profile.profile->>'avatarUrl' AS "avatarUrl",
        profile.profile->>'major' AS major,
        profile.profile->>'institution' AS institution,
        COALESCE(votes.score, 0)::int AS score,
        COALESCE(votes.mine, 0)::int AS "myVote",
        (post.author = ${subject} OR ${isAdmin}) AS "canDelete",
        (post.author = ${subject} OR ${isAdmin}) AS "canEdit",
        (SELECT count(*)::int FROM campus_plaza_comments comment
          WHERE comment.post_id = post.id) AS "commentCount"
      FROM campus_plaza_posts post
      JOIN campus_people author ON author.subject = post.author
      LEFT JOIN campus_profiles profile ON profile.subject = post.author
      LEFT JOIN LATERAL (
        SELECT SUM(vote.value)::int AS score,
          MAX(vote.value) FILTER (WHERE vote.subject = ${subject})::int AS mine
        FROM campus_plaza_votes vote
        WHERE vote.post_id = post.id
      ) votes ON true
      ORDER BY post.created_at DESC, post.id DESC
      LIMIT 100`;
    const comments = await sql`SELECT comment.id::text AS id, comment.post_id::text AS "postId",
        comment.body, comment.created_at AS "createdAt",
        author.invite_code AS code, author.display_name AS name, author.points,
        profile.profile->>'avatarUrl' AS "avatarUrl",
        profile.profile->>'major' AS major,
        profile.profile->>'institution' AS institution,
        (comment.author = ${subject} OR ${isAdmin}) AS "canDelete"
      FROM campus_plaza_comments comment
      JOIN campus_people author ON author.subject = comment.author
      LEFT JOIN campus_profiles profile ON profile.subject = comment.author
      WHERE comment.post_id IN (
        SELECT recent.id FROM campus_plaza_posts recent
        ORDER BY recent.created_at DESC, recent.id DESC
        LIMIT 100
      )
      ORDER BY comment.created_at, comment.id
      LIMIT 1000`;
    const topics = await sql`SELECT min(tag) AS topic, count(*)::int AS count
      FROM campus_plaza_posts post
      CROSS JOIN LATERAL unnest(COALESCE(post.tags, ARRAY[post.topic])) AS tag
      GROUP BY lower(tag)
      ORDER BY count DESC, lower(tag) ASC`;
    const activity = await sql`SELECT 'post' AS kind, post.id::text AS id,
        post.id::text AS "postId", post.title, post.body AS excerpt,
        post.created_at AS "createdAt"
      FROM campus_plaza_posts post
      WHERE post.author = ${subject}
      UNION ALL
      SELECT 'reply' AS kind, comment.id::text AS id,
        comment.post_id::text AS "postId", parent.title, comment.body AS excerpt,
        comment.created_at AS "createdAt"
      FROM campus_plaza_comments comment
      JOIN campus_plaza_posts parent ON parent.id = comment.post_id
      WHERE comment.author = ${subject}
      ORDER BY "createdAt" DESC
      LIMIT 20`;
    return send({ posts, comments, topics, activity });
  }

  if (request.method !== "PUT") return send({ error: "Method not allowed." }, 405);
  if (Number(request.headers.get("content-length")) > 20000) return send({ error: "Post is too large." }, 413);
  const { action, topic, tags, title, body, course, courses, postId, commentId, value } = await request.json();

  if (["post-create", "post-update", "comment-create"].includes(action)) {
    const [restriction] = await sql`SELECT community_muted_until AS "communityMutedUntil", reason
      FROM campus_account_restrictions
      WHERE subject = ${subject} AND community_muted_until > now()`;
    if (restriction) {
      const lift = new Date(restriction.communityMutedUntil)
        .toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      return send({
        error: `Community posting is paused until ${lift}.`,
        code: "COMMUNITY_MUTED",
        restriction,
      }, 423);
    }
  }

  if (action === "post-create") {
    const cleanTagValues = cleanTags(tags, topic);
    const cleanTitle = cleanText(title, 140);
    const cleanBody = cleanText(body, 6000);
    const cleanCourseValues = cleanCourses(courses, course);
    const primaryCourse = cleanCourseValues[0] || null;
    if (!cleanTagValues.length) return send({ error: "Add at least one tag." }, 400);
    if (cleanTitle.length < 3) return send({ error: "Enter a title with at least 3 characters." }, 400);
    if (!cleanBody) return send({ error: "Write something in your post." }, 400);
    const tagsJson = JSON.stringify(cleanTagValues);
    const [saved] = await sql`WITH inserted AS (
        INSERT INTO campus_plaza_posts (author, topic, tags, title, body, course, courses)
        VALUES (${subject}, ${cleanTagValues[0]},
          ARRAY(SELECT jsonb_array_elements_text(${tagsJson}::jsonb)), ${cleanTitle}, ${cleanBody},
          ${primaryCourse ? JSON.stringify(primaryCourse) : null}::jsonb,
          ${JSON.stringify(cleanCourseValues)}::jsonb)
        RETURNING id, author, topic, tags, title, body, course, courses, created_at
      ), recorded AS (
        INSERT INTO campus_point_events (subject, delta, reason, source_id, course)
        SELECT author, 1, 'plaza_post', md5('plaza-post:' || id::text)::uuid, 'Plaza discussion'
        FROM inserted
        ON CONFLICT DO NOTHING
        RETURNING subject
      ), adjusted AS (
        UPDATE campus_people person SET points = person.points + 1
        FROM recorded WHERE person.subject = recorded.subject
        RETURNING person.points
      )
      SELECT inserted.id::text AS id, inserted.topic, inserted.tags, inserted.title, inserted.body,
        inserted.course, inserted.courses, inserted.created_at AS "createdAt",
        COALESCE((SELECT points FROM adjusted),
          (SELECT points FROM campus_people WHERE subject = ${subject}), 0) AS points,
        EXISTS(SELECT 1 FROM recorded) AS awarded
      FROM inserted`;
    const { points, awarded, ...post } = saved;
    if (post?.id) await notifyPlazaPost(sql, subject, post.id);
    return send({ post, points: Number(points) || 0, awarded: Boolean(awarded) });
  }

  if (action === "comment-create") {
    const validPostId = String(postId || "");
    const cleanBody = cleanText(body, 2500);
    if (!/^\d{1,19}$/.test(validPostId)) return send({ error: "Post unavailable." }, 400);
    if (!cleanBody) return send({ error: "Write a comment first." }, 400);
    const [saved] = await sql`WITH inserted AS (
        INSERT INTO campus_plaza_comments (post_id, author, body)
        SELECT post.id, ${subject}, ${cleanBody}
        FROM campus_plaza_posts post WHERE post.id = ${validPostId}
        RETURNING id, post_id, author, body, created_at
      ), recorded AS (
        INSERT INTO campus_point_events (subject, delta, reason, source_id, course)
        SELECT author, 1, 'plaza_reply', md5('plaza-reply:' || id::text)::uuid, 'Plaza reply'
        FROM inserted
        ON CONFLICT DO NOTHING
        RETURNING subject
      ), adjusted AS (
        UPDATE campus_people person SET points = person.points + 1
        FROM recorded WHERE person.subject = recorded.subject
        RETURNING person.points
      )
      SELECT inserted.id::text AS id, inserted.post_id::text AS "postId", inserted.body,
        inserted.created_at AS "createdAt",
        COALESCE((SELECT points FROM adjusted),
          (SELECT points FROM campus_people WHERE subject = ${subject}), 0) AS points,
        EXISTS(SELECT 1 FROM recorded) AS awarded
      FROM inserted`;
    if (!saved) return send({ error: "Post unavailable." }, 404);
    const { points, awarded, ...comment } = saved;
    if (comment?.id) await notifyPlazaReply(sql, subject, validPostId, comment.id);
    return send({ comment, points: Number(points) || 0, awarded: Boolean(awarded) });
  }

  if (action === "vote") {
    const validPostId = String(postId || "");
    const cleanValue = Number(value);
    if (!/^\d{1,19}$/.test(validPostId) || ![-1, 0, 1].includes(cleanValue)) {
      return send({ error: "Invalid vote." }, 400);
    }
    const [post] = await sql`SELECT id, author FROM campus_plaza_posts WHERE id = ${validPostId}`;
    if (!post) return send({ error: "Post unavailable." }, 404);
    const [previous] = await sql`SELECT value FROM campus_plaza_votes
      WHERE post_id = ${validPostId} AND subject = ${subject}`;
    if (cleanValue === 0) {
      await sql`DELETE FROM campus_plaza_votes WHERE post_id = ${validPostId} AND subject = ${subject}`;
    } else {
      await sql`INSERT INTO campus_plaza_votes (post_id, subject, value)
        VALUES (${validPostId}, ${subject}, ${cleanValue})
        ON CONFLICT (post_id, subject)
        DO UPDATE SET value = excluded.value, updated_at = now()`;
    }
    if (cleanValue !== 0 && cleanValue !== Number(previous?.value || 0)) {
      await notifyPlazaVote(sql, subject, validPostId, cleanValue);
    }
    return send({ ok: true, value: cleanValue });
  }

  if (action === "post-delete") {
    const validPostId = String(postId || "");
    if (!/^\d{1,19}$/.test(validPostId)) return send({ error: "Post unavailable." }, 400);
    const [post] = await sql`SELECT author FROM campus_plaza_posts WHERE id = ${validPostId}`;
    if (!post) return send({ error: "Post unavailable." }, 404);
    if (post.author !== subject && !isAdmin) {
      return send({ error: "Only the author or an administrator can delete this post." }, 403);
    }
    await sql`DELETE FROM campus_plaza_posts WHERE id = ${validPostId}`;
    return send({ ok: true, deleted: true });
  }

  if (action === "post-update") {
    const validPostId = String(postId || "");
    const cleanTagValues = cleanTags(tags, topic);
    const cleanTitle = cleanText(title, 140);
    const cleanBody = cleanText(body, 6000);
    const cleanCourseValues = cleanCourses(courses, course);
    const primaryCourse = cleanCourseValues[0] || null;
    if (!/^\d{1,19}$/.test(validPostId)) return send({ error: "Post unavailable." }, 400);
    if (!cleanTagValues.length) return send({ error: "Add at least one tag." }, 400);
    if (cleanTitle.length < 3) return send({ error: "Enter a title with at least 3 characters." }, 400);
    if (!cleanBody) return send({ error: "Write something in your post." }, 400);
    const [existing] = await sql`SELECT author FROM campus_plaza_posts WHERE id = ${validPostId}`;
    if (!existing) return send({ error: "Post unavailable." }, 404);
    if (existing.author !== subject && !isAdmin) {
      return send({ error: "Only the author or an administrator can edit this post." }, 403);
    }
    const tagsJson = JSON.stringify(cleanTagValues);
    const [post] = await sql`UPDATE campus_plaza_posts
      SET topic = ${cleanTagValues[0]},
        tags = ARRAY(SELECT jsonb_array_elements_text(${tagsJson}::jsonb)),
        title = ${cleanTitle},
        body = ${cleanBody},
        course = ${primaryCourse ? JSON.stringify(primaryCourse) : null}::jsonb,
        courses = ${JSON.stringify(cleanCourseValues)}::jsonb,
        updated_at = now()
      WHERE id = ${validPostId}
      RETURNING id::text AS id, topic, tags, title, body, course, courses,
        created_at AS "createdAt", updated_at AS "updatedAt"`;
    return send({ post });
  }

  if (action === "comment-delete") {
    const validCommentId = String(commentId || "");
    if (!/^\d{1,19}$/.test(validCommentId)) return send({ error: "Comment unavailable." }, 400);
    const [comment] = await sql`SELECT author FROM campus_plaza_comments WHERE id = ${validCommentId}`;
    if (!comment) return send({ error: "Comment unavailable." }, 404);
    if (comment.author !== subject && !isAdmin) {
      return send({ error: "Only the comment author or an administrator can delete this comment." }, 403);
    }
    await sql`DELETE FROM campus_plaza_comments WHERE id = ${validCommentId}`;
    return send({ ok: true, deleted: true });
  }

  return send({ error: "Unknown action." }, 400);
}
