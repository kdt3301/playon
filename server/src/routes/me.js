import { Router } from 'express';
import { errors } from '../errors.js';
import { requireAuth } from '../auth/middleware.js';
import { toUserDto } from '../auth/userDto.js';
import { validateProfileUpdate } from '../auth/validation.js';

// 로그인한 회원 본인 정보 (API-12, API-13)
export function meRouter({ db }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    res.json(toUserDto(req.user));
  });

  // 이름·전화번호만 수정 (이메일은 로그인 아이디라 변경 불가)
  router.patch('/', async (req, res) => {
    const { values, errors: fieldErrors } = validateProfileUpdate(req.body, req.user);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
    await db.execute(
      `UPDATE \`user\`
          SET display_name = COALESCE(?, display_name),
              phone = IF(?, ?, phone),
              version = version + 1
        WHERE id = ?`,
      [values.displayName ?? null, 'phone' in values, values.phone ?? null, req.user.id],
    );
    const [rows] = await db.execute('SELECT * FROM `user` WHERE id = ?', [req.user.id]);
    res.json(toUserDto(rows[0]));
  });

  return router;
}
