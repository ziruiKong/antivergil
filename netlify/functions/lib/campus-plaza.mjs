import { adminSubjects as siteAdmins } from "./admins.mjs";
function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

const adminSubjects = siteAdmins();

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
          post.best_comment_id::text AS "bestCommentId",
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
        post.best_comment_id::text AS "bestCommentId",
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
  const { action, topic, tags, title, body, course, courses, postId, commentId, value, note } = await request.json();

  if (["post-create", "post-update", "comment-create", "buddy-join"].includes(action)) {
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

  // The person who asked (or an administrator) marks one reply as the best answer, or clears it.
  if (action === "best-answer") {
    const validPostId = String(postId || "");
    const validCommentId = commentId == null || commentId === "" ? null : String(commentId);
    if (!/^\d{1,19}$/.test(validPostId) || (validCommentId && !/^\d{1,19}$/.test(validCommentId))) {
      return send({ error: "Reply unavailable." }, 400);
    }
    const [post] = await sql`SELECT author FROM campus_plaza_posts WHERE id = ${validPostId}`;
    if (!post) return send({ error: "Post unavailable." }, 404);
    if (post.author !== subject && !isAdmin) {
      return send({ error: "Only the person who asked can pick the best answer." }, 403);
    }
    if (validCommentId) {
      const [reply] = await sql`SELECT id FROM campus_plaza_comments
        WHERE id = ${validCommentId} AND post_id = ${validPostId}`;
      if (!reply) return send({ error: "Reply unavailable." }, 404);
    }
    await sql`UPDATE campus_plaza_posts SET best_comment_id = ${validCommentId} WHERE id = ${validPostId}`;
    return send({ ok: true, bestCommentId: validCommentId });
  }

  if (String(action || "").startsWith("buddy-")) return campusBuddies(send, sql, subject, action, { courses, course, note });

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

// Course buddies: people opt in with the courses they want to be matched on, then get one random
// person who shares a course, has not been shown to them in the last two weeks and is not
// already a friend. Matching only ever happens between people who both joined.
function cleanBuddyCourses(value) {
  const unique = new Set();
  for (const item of Array.isArray(value) ? value : []) {
    const code = cleanText(typeof item === "string" ? item : item?.code, 24).toUpperCase().replace(/\s+/g, " ");
    if (!/^[A-Z0-9][A-Z0-9 &.-]{2,23}$/.test(code)) continue;
    unique.add(code);
    if (unique.size === 12) break;
  }
  return [...unique];
}

async function campusBuddies(send, sql, subject, action, { courses, course, note }) {
  if (action === "buddy-status") {
    const [entry] = await sql`SELECT courses, note FROM campus_buddy_pool WHERE subject = ${subject}`;
    return send({ inPool: Boolean(entry), courses: entry?.courses || [], note: entry?.note || "" });
  }
  if (action === "buddy-leave") {
    await sql`DELETE FROM campus_buddy_pool WHERE subject = ${subject}`;
    return send({ ok: true, inPool: false });
  }
  if (action === "buddy-join") {
    const list = cleanBuddyCourses(courses);
    if (!list.length) return send({ error: "Add a course to your plan first." }, 400);
    const cleanNote = cleanText(note, 140);
    const listJson = JSON.stringify(list);
    await sql`INSERT INTO campus_buddy_pool (subject, courses, note, updated_at)
      VALUES (${subject}, ARRAY(SELECT jsonb_array_elements_text(${listJson}::jsonb)), ${cleanNote}, now())
      ON CONFLICT (subject) DO UPDATE SET courses = excluded.courses, note = excluded.note, updated_at = now()`;
    return send({ ok: true, inPool: true, courses: list, note: cleanNote });
  }
  if (action !== "buddy-match") return send({ error: "Unknown action." }, 400);

  const [mine] = await sql`SELECT courses FROM campus_buddy_pool WHERE subject = ${subject}`;
  if (!mine) return send({ error: "Join course buddies first.", code: "BUDDY_NOT_JOINED" }, 409);
  const wanted = cleanBuddyCourses(course ? [course] : mine.courses).filter((code) => mine.courses.includes(code));
  if (!wanted.length) return send({ error: "Pick one of your listed courses." }, 400);
  const wantedJson = JSON.stringify(wanted);
  const pick = async (skipRecent) => {
    const [row] = await sql`SELECT pool.subject, person.invite_code AS code, person.display_name AS name,
        profile.profile->>'avatarUrl' AS "avatarUrl",
        profile.profile->>'major' AS major,
        profile.profile->>'institution' AS institution,
        pool.note,
        ARRAY(SELECT unnest(pool.courses) INTERSECT SELECT jsonb_array_elements_text(${wantedJson}::jsonb)) AS "sharedCourses"
      FROM campus_buddy_pool pool
      JOIN campus_people person ON person.subject = pool.subject
      LEFT JOIN campus_profiles profile ON profile.subject = pool.subject
      WHERE pool.subject <> ${subject}
        AND pool.updated_at > now() - interval '150 days'
        AND pool.courses && ARRAY(SELECT jsonb_array_elements_text(${wantedJson}::jsonb))
        AND NOT EXISTS (
          SELECT 1 FROM campus_friendships friend
          WHERE friend.person_a = least(${subject}, pool.subject)
            AND friend.person_b = greatest(${subject}, pool.subject)
        )
        AND (${!skipRecent} OR NOT EXISTS (
          SELECT 1 FROM campus_buddy_matches seen
          WHERE seen.subject = ${subject} AND seen.other = pool.subject
            AND seen.created_at > now() - interval '14 days'
        ))
      ORDER BY random()
      LIMIT 1`;
    return row;
  };
  // Someone new first; when everyone has been shown recently, anyone who still fits.
  const match = (await pick(true)) || (await pick(false));
  if (!match) return send({ match: null });
  const sharedJson = JSON.stringify(match.sharedCourses || []);
  await sql`INSERT INTO campus_buddy_matches (subject, other, courses, created_at)
    VALUES (${subject}, ${match.subject}, ARRAY(SELECT jsonb_array_elements_text(${sharedJson}::jsonb)), now())
    ON CONFLICT (subject, other) DO UPDATE SET courses = excluded.courses, created_at = now()`;
  const { subject: _hidden, ...person } = match;
  return send({ match: person });
}
